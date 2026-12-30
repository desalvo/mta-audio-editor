/*
 * Test-only virtual ALSA cable. One duplex PortAudio stream per process.
 * No kernel modules, global ALSA configuration, speakers or microphones.
 * The two ends use a monotonic timer. The fixed delay is synthetic.
 */
#include <alsa/asoundlib.h>
#include <alsa/pcm_external.h>
#include <errno.h>
#include <poll.h>
#include <pthread.h>
#include <stdint.h>
#include <sys/timerfd.h>
#include <unistd.h>

enum { CHANNELS = 2, CAPACITY = 65536, DELAY = 8192 };
static float ring[CAPACITY][CHANNELS];
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static unsigned opened[2];

typedef struct {
    snd_pcm_ioplug_t io;
    snd_pcm_uframes_t position;
} Cable;

static int stop(snd_pcm_ioplug_t *io) {
    const struct itimerspec off = {0};
    return timerfd_settime(io->poll_fd, 0, &off, NULL) ? -errno : 0;
}

static int prepare(snd_pcm_ioplug_t *io) {
    Cable *c = io->private_data;
    c->position = 0;
    pthread_mutex_lock(&lock);
    memset(ring, 0, sizeof ring);
    pthread_mutex_unlock(&lock);
    return stop(io);
}

static int start(snd_pcm_ioplug_t *io) {
    long ns = 1000000000ULL * io->period_size / io->rate;
    const struct itimerspec timer = {{0, ns}, {0, ns}};
    return timerfd_settime(io->poll_fd, 0, &timer, NULL) ? -errno : 0;
}

static snd_pcm_sframes_t position(snd_pcm_ioplug_t *io) {
    Cable *c = io->private_data;
    return c->position;
}

static int revents(snd_pcm_ioplug_t *io, struct pollfd *p, unsigned n, unsigned short *events) {
    if (n != 1) return -EINVAL;
    *events = p->revents & (POLLERR | POLLHUP | POLLNVAL);
    /* Fill the output FIFO before the playback timer starts. This virtual
       device advances by one period per successful poll, not wall-clock
       samples missed by the process. It cannot measure device latency. */
    if (io->stream == SND_PCM_STREAM_PLAYBACK && io->state == SND_PCM_STATE_PREPARED) {
        *events |= POLLOUT;
    } else if (p->revents & POLLIN) {
        uint64_t ticks;
        if (read(io->poll_fd, &ticks, sizeof ticks) != sizeof ticks) return -EIO;
        Cable *c = io->private_data;
        c->position = (c->position + io->period_size) % io->buffer_size;
        *events |= io->stream == SND_PCM_STREAM_CAPTURE ? POLLIN : POLLOUT;
    }
    return 0;
}

static snd_pcm_sframes_t transfer(snd_pcm_ioplug_t *io, const snd_pcm_channel_area_t *areas,
                                  snd_pcm_uframes_t offset, snd_pcm_uframes_t count) {
    const int capture = io->stream == SND_PCM_STREAM_CAPTURE;
    if (areas[0].step != 64 || areas[0].first != 0 || areas[1].first != 32 ||
        areas[0].addr != areas[1].addr || areas[1].step != 64)
        return -EINVAL;
    float *frames = (float *)areas[0].addr + offset * CHANNELS;
    pthread_mutex_lock(&lock);
    for (snd_pcm_uframes_t i = 0; i < count; ++i) {
        size_t slot = (io->appl_ptr + i + CAPACITY - (capture ? DELAY : 0)) % CAPACITY;
        float *pair = frames + i * CHANNELS;
        if (capture) {
            memcpy(pair, ring[slot], sizeof ring[slot]);
            memset(ring[slot], 0, sizeof ring[slot]);
        } else {
            memcpy(ring[slot], pair, sizeof ring[slot]);
        }
    }
    pthread_mutex_unlock(&lock);
    return count;
}

static int release(snd_pcm_ioplug_t *io) {
    close(io->poll_fd);
    pthread_mutex_lock(&lock);
    opened[io->stream] = 0;
    pthread_mutex_unlock(&lock);
    free(io->private_data);
    return 0;
}

static const snd_pcm_ioplug_callback_t callbacks = {
    .start = start, .stop = stop, .prepare = prepare, .pointer = position,
    .transfer = transfer, .close = release, .poll_revents = revents
};

SND_PCM_PLUGIN_DEFINE_FUNC(mtalab) {
    (void)root;
    (void)conf;
    Cable *c = calloc(1, sizeof *c);
    if (!c) return -ENOMEM;
    snd_pcm_ioplug_t *io = &c->io;
    io->version = SND_PCM_IOPLUG_VERSION;
    io->name = "MTA Virtual Loopback";
    io->private_data = c;
    io->callback = &callbacks;
    io->poll_fd = timerfd_create(CLOCK_MONOTONIC, TFD_CLOEXEC | TFD_NONBLOCK);
    if (io->poll_fd < 0) { int err = -errno; free(c); return err; }
    io->poll_events = POLLIN;
    pthread_mutex_lock(&lock);
    if (opened[stream]) {
        pthread_mutex_unlock(&lock);
        close(io->poll_fd);
        free(c);
        return -EBUSY;
    }
    opened[stream] = 1;
    pthread_mutex_unlock(&lock);
    io->stream = stream;
    int err = snd_pcm_ioplug_create(io, name, stream, mode);
    if (err < 0) { release(io); return err; }
    const unsigned access[] = {SND_PCM_ACCESS_RW_INTERLEAVED};
    const unsigned format[] = {SND_PCM_FORMAT_FLOAT_LE};
    const unsigned rates[] = {44100, 48000, 96000};
    if ((err = snd_pcm_ioplug_set_param_list(io, SND_PCM_IOPLUG_HW_ACCESS, 1, access)) < 0 ||
        (err = snd_pcm_ioplug_set_param_list(io, SND_PCM_IOPLUG_HW_FORMAT, 1, format)) < 0 ||
        (err = snd_pcm_ioplug_set_param_list(io, SND_PCM_IOPLUG_HW_RATE, 3, rates)) < 0 ||
        (err = snd_pcm_ioplug_set_param_minmax(io, SND_PCM_IOPLUG_HW_CHANNELS, 2, 2)) < 0 ||
        (err = snd_pcm_ioplug_set_param_minmax(io, SND_PCM_IOPLUG_HW_PERIOD_BYTES, 512, 32768)) < 0 ||
        (err = snd_pcm_ioplug_set_param_minmax(io, SND_PCM_IOPLUG_HW_BUFFER_BYTES, 2048, 65536)) < 0 ||
        (err = snd_pcm_ioplug_set_param_minmax(io, SND_PCM_IOPLUG_HW_PERIODS, 2, 16)) < 0) {
        snd_pcm_ioplug_delete(io);
        return err;
    }
    *pcmp = io->pcm;
    return 0;
}
SND_PCM_PLUGIN_SYMBOL(mtalab);
