# F6 · Revisione indipendente 2 / Independent review 2

**29 December 2026 · MTA `a336d027228297ddd19a574583d2572008d3fb53` · private, local, non-commercial RC profile**

**IT.** Ho confrontato direttamente i file locali con le fonti pubbliche e gli hash previsti. In questo profilo ammetto un checkpoint di conversione vocale e un banco GM alle condizioni sotto indicate. È una revisione AI documentale e tecnica. Copre i file esaminati nel laboratorio Linux. Le copie installate su altri host, eventuali pesi remoti, le voci di terzi e i diritti sui singoli brani richiedono riscontri separati.

**EN.** I independently compared local bytes with published sources and expected digests. One conversion checkpoint and one GM bank qualify for this private profile under the conditions below. This AI review covers the observed Linux test installation. Other hosts, remote weights, voice consent and rights to individual songs remain separate.

## Ammissione / Admission

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| OpenVoice V2 converter · checkpoint.pth | 131320490 | `9652c27e92b6b2a91632590ac9962ef7ae2b712e5c5b7f4c34ec55ee2b37ab9e` |
| Converter config.json | 838 | `9dfff60350b8c63f2c664efd92a61b2516efb22671466960f0e5dfebd881fa47` |
| MyShell LICENSE | 1057 | `bb3541f421e6273d3a3e3dd5bdba2bd3b79a3c2eadca65cde9c62c2467903ac0` |
| FluidR3_GM.sf2 · 3.1 | 148398306 | `74594e8f4250680adf590507a306655a299935343583256f3b722c48a1bc1cb0` |
| Original fluid-soundfont 3.1 archive | 134835922 | `2621acaa1c78e4abdb24bdd163230cc577e61276936d6aa6e3180582142f0343` |
| Fluid COPYING | 1086 | `8ef830b65c97a976b86e34bb5fde08d99dfb1db13c4149b5b20bc837ac6c4568` |
| Fluid README | 1042 | `2f92d462684629f207e43815115b79d7f1ce130d30ca8792b7d82b398a8306f9` |

- **OpenVoice V2.** [MyShell model card](https://huggingface.co/myshell-ai/OpenVoiceV2), [publisher digest and MIT label](https://huggingface.co/myshell-ai/OpenVoiceV2/blob/main/converter/checkpoint.pth), [configuration](https://huggingface.co/myshell-ai/OpenVoiceV2/blob/main/converter/config.json), [MIT notice](https://github.com/myshell-ai/OpenVoice/blob/main/LICENSE). All nine files selected by `app/tone_clone.py` matched their pins, including the converter, config, notice and six Python source files. Keep the 2024 MyShell notice and permission terms. Use only authorized voices. Conservare il testo MIT di MyShell e usare solo voci autorizzate. Nessun altro modello vocale è incluso nella decisione.
- **FluidR3 GM.** [Frank Wen’s declaration](https://sources.debian.org/src/fluid-soundfont/3.1-5.3/README/), [MIT conditions](https://sources.debian.org/src/fluid-soundfont/3.1-5.3/COPYING/), [Debian archive record](https://packages.debian.org/source/bookworm/fluid-soundfont). The local bank matches the archive member byte-for-byte by SHA-256. Source archive size and digest match `app/gm_installer.py`. The Debian published archive checksum also matched. Keep the copyright and permission notice with each copy. In this manual fixture the notice and README are inside the adjacent source archive. The MTA installer extracts both alongside the bank. Conservare COPYING e README anche se si sposta il solo banco. In laboratorio entrambi sono nell’archivio originale accanto al banco. Preferire l’installazione gestita.

## Esclusioni / Exclusions

- **ACE Music V1 Flash 0.4.3.** [Apache-2.0 code](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE) and a separate [model agreement and acceptable use policy](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE). Local source tree only. No weights admitted. Prima dell’uso occorrono verifica degli esatti pesi e delle condizioni per lo scenario prescelto, inclusi eventuali servizi per terzi.
- **FluidR3 GS** is an unused archive member only. **TimGM6mb.sf2** is the system default, [GPL-2](https://metadata.ftp-master.debian.org/changelogs/main/t/timgm6mb-soundfont/timgm6mb-soundfont_1.3-5_copyright), SHA-256 `c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854`. MTA’s FluidR3 path does not select either. Il profilo ammette il solo banco GM verificato.
- An external [CHOW Tape Model](https://github.com/jatinchowdhury18/AnalogTapeModel) VST3 test binary is a separate DSP plugin. No separate checkpoint file accompanied it. Nessuna autorizzazione alla redistribuzione del plugin o dei binari.
- No additional loadable checkpoints were identified in the Git tree, local MTA application data, managed Linux model locations, Torch/Hugging Face caches or the selected test roots. The MR-MT3 validation NPZ stores outputs (tokens and frame times). No ACE-Step, MR-MT3, YourMT3, Demucs, Whisper, DiffSinger or other optional weights are approved by this review. Assenza locale e disponibilità in catalogo non autorizzano versioni future.

**Vincolo / Boundary.** Riesaminare i cambiamenti di file o di perimetro prima dell’attivazione. Require a fresh inventory and independent review before admitting additional or changed assets. This record grants no blanket commercial, distribution or server clearance.
