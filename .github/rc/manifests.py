"""Render CPU-only disposable test resources from the shipped K8s manifests."""
import json
from pathlib import Path
import sys
import yaml


def manifest(path):
    return yaml.safe_load(Path("k8s", path + ".yaml").read_text())


def resources(image):
    deploy = manifest("base/deployment")
    pod = deploy["spec"]["template"]["spec"]
    editor, sidecar = pod["containers"]
    assert sidecar["name"] == "ace-step" and editor["name"] == "mta-audio-editor"
    pod["containers"] = [editor]
    editor.update(image=image, imagePullPolicy="Never")
    # Exercise a separate pull worker identity. No model or GPU sidecar.
    editor["env"] = [e for e in editor["env"] if e["name"].startswith("MTA_ADMIN_")
                     or e["name"] == "MTA_SHARED_MEDIA_DIR"]
    for name, value in {"MTA_AI_EXECUTION_MODE": "pull", "MTA_DEMUCS_MODEL_AUTO_UPDATE": "false",
                        "MTA_UVR_KARA2_AUTO_REPAIR": "0"}.items():
        editor["env"].append({"name": name, "value": value})
    for key, obj in (("volumeMounts", editor), ("volumes", pod)):
        obj[key] = [v for v in obj[key] if v["name"] in ("tmp", "data")]
    claim = manifest("base/pvc")
    claim["spec"]["resources"]["requests"]["storage"] = "1Gi"
    ingress = manifest("overlays/nginx/ingress")
    ingress["metadata"].pop("annotations")
    ingress["spec"]["ingressClassName"] = "traefik"
    ingress["spec"]["rules"][0]["host"] = "mta.example.test"
    return [claim, deploy, manifest("base/service"), ingress]


if __name__ == "__main__":
    print(json.dumps({"apiVersion": "v1", "kind": "List", "items": resources(sys.argv[1])}))
