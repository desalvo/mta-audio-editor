"""Original admitted policy propagation to supported trusted subprocess adapters.

The environment is a parent/child consistency boundary, not remote attestation
or confinement of an operator-owned opaque executable.
"""
from dataclasses import asdict
import json
import os

KEY='MTA_AI_ADMITTED_POLICY'

_STARTUP_INJECTION_KEYS=frozenset({'PYTHONPATH','PYTHONHOME','PYTHONSTARTUP','PYTHONUSERBASE',
    'PYTHONINSPECT','PYTHONBREAKPOINT','LD_PRELOAD','LD_AUDIT','DYLD_INSERT_LIBRARIES','DYLD_FORCE_FLAT_NAMESPACE'})


def isolated_env(environment=None):
    """Preserve model/device policy while excluding interpreter/loader injection."""
    source=os.environ if environment is None else environment
    from .rc_profile import locked
    blocked=_STARTUP_INJECTION_KEYS
    if locked():
        blocked=blocked|{'LD_LIBRARY_PATH','DYLD_LIBRARY_PATH','DYLD_FRAMEWORK_PATH','PYTHONPLATLIBDIR',
                         'DYLD_FALLBACK_LIBRARY_PATH','DYLD_FALLBACK_FRAMEWORK_PATH','DYLD_ROOT_PATH',
                         'MTA_RC_PEER_FILE','MTA_ESPEAK_LIBRARY','MTA_ESPEAK_DATA'}
        source={**source,'MTA_RC_PROFILE':'private'}
    return {key:value for key,value in source.items()
            if (key.decode('ascii','ignore') if isinstance(key,bytes) else key).upper() not in blocked}


def admitted_env(kind,decision):
    return {KEY:json.dumps({'schema':'mta-execution-policy-1','kind':kind,'decision':asdict(decision)},
                          sort_keys=True,separators=(',',':'),allow_nan=False)}


def verify_plan(plan):
    from .ai_remote_transport import _unique_pairs
    from .model_license_policy import evaluate
    raw=os.environ.get(KEY,'')
    if not raw or len(raw)>8192:
        raise ValueError('Original admitted worker policy required')
    value=json.loads(raw,object_pairs_hook=_unique_pairs)
    if (not isinstance(value,dict) or set(value)!={'schema','kind','decision'}
            or value['schema']!='mta-execution-policy-1' or not isinstance(plan,dict)
            or value['kind']!=plan.get('kind')):
        raise ValueError('Original admitted worker kind required')
    from .rc_profile import locked
    if locked():
        import sys
        from .rc_execution import dependencies, installed
        if not (sys.flags.no_site and sys.flags.isolated and sys.flags.dont_write_bytecode
                and sys.path[-1] == str(dependencies())):
            raise ValueError("Isolated private worker required")
        installed(value["kind"])
    actual=admitted_env(value['kind'],evaluate(value['kind'],plan))[KEY]
    if json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)!=actual:
        raise ValueError('Worker policy or installed assets changed since admission')
