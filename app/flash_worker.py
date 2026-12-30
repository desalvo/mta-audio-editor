"""One local ACE Music V1 Flash session. Run with the isolated acemusic interpreter."""

import argparse
from importlib.metadata import version
import json
from pathlib import Path
import sys


def plan(root, backend, values):
    from acemusic.backend import add_model_arguments, worker_commands
    from acemusic.options import validate_options

    parser = argparse.ArgumentParser()
    add_model_arguments(parser)
    flags = {
        "rocm": ["--backend", "pytorch", "--lm-backend", "nanovllm", "--audio-device", "cuda", "--lm-device", "cuda"],
        "cpu": ["--backend", "pytorch", "--lm-backend", "transformers", "--audio-device", "cpu", "--lm-device", "cpu"],
        "mlx": ["--backend", "mlx", "--lm-backend", "mlx", "--bits", "4"],
    }
    args = parser.parse_args(["--models", str(root), *flags[backend]])
    return worker_commands(args), validate_options(values)


def main():
    if not __package__:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from app.rc_profile import locked

    if locked():
        raise SystemExit("Flash weights outside reviewed private RC profile")
    if version("acemusic") != "0.4.3":
        raise SystemExit(10)
    backend = sys.argv[2]
    if backend == "rocm":
        import torch

        if not (torch.version.hip and torch.cuda.is_available()):
            raise SystemExit(11)
    from acemusic.audio_output import committed_pcm, write_wav
    from acemusic.pipeline import Pipeline
    from acemusic.session import Session

    if sys.argv[1] == "--check":
        from importlib import import_module

        for name in (
            ["mlx.core", "mlx_lm", "mlx_dspark"]
            if backend == "mlx"
            else [
                "torch",
                "transformers",
                "acemusic.backend.pytorch.worker",
                "acemusic.backend.pytorch.lm_" + ("nanovllm" if backend == "rocm" else "transformers"),
            ]
        ):
            import_module(name)
        if backend != "mlx":
            getattr(import_module("transformers"), "Qwen3_5ForCausalLM")
        return
    commands, options = plan(Path(sys.argv[1]), backend, json.loads(sys.stdin.buffer.read()))
    take = Session(Path.cwd(), options)
    engine = Pipeline(commands, take.directory / "logs", staged=False, quiet=True)
    try:
        engine.run(take)
        if take.status != "complete":
            raise SystemExit(12)
        write_wav(committed_pcm(take.pcm), Path("song.wav"))
    finally:
        engine.close()


if __name__ == "__main__":
    main()
