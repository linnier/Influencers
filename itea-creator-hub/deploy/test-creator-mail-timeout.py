import importlib.util
from pathlib import Path
spec=importlib.util.spec_from_file_location('creator_timeout',Path(__file__).with_name('update-creator-mail-timeout.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
other='location /other/ { proxy_read_timeout 17s; proxy_pass http://127.0.0.1:1234; }\n'
ours='location ^~ /creators/ {\n    proxy_pass http://127.0.0.1:8796;\n    proxy_read_timeout 120s;\n}\n'
changed=m.update_text(other+ours);assert changed.startswith(other);assert '300s' in changed;assert '120s' not in changed;assert m.update_text(changed)==changed
assert '300s' in m.update_text(ours.replace('    proxy_read_timeout 120s;\n',''))
for bad in [other,ours.replace('8796','9999'),ours+ours]:
    try:m.update_text(bad)
    except ValueError:pass
    else:raise AssertionError('Unsafe config accepted')
print('PASS creator timeout: only exact creator upstream changed, unrelated route preserved, idempotent, missing timeout added, missing/duplicate/wrong upstream rejected.')
