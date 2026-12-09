#!/usr/bin/env python3
"""Raise only the managed /creators/ proxy read timeout; back up, validate and reload."""
from pathlib import Path
from datetime import datetime, timezone
import argparse,re,shutil,subprocess
TOKEN=re.compile(r'''\#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{}]|[^\s{};\#"']+|;''')
def update_text(text):
    tokens=[(m.group(),m.start(),m.end()) for m in TOKEN.finditer(text) if not m.group().startswith('#')]
    matches=[]
    for i,(value,start,end) in enumerate(tokens):
        if value!='location' or i+3>=len(tokens):continue
        j=i+1
        if tokens[j][0]=='^~':j+=1
        if tokens[j][0]!='/creators/' or tokens[j+1][0]!='{':continue
        depth=1;k=j+2
        while k<len(tokens) and depth:
            if tokens[k][0]=='{':depth+=1
            elif tokens[k][0]=='}':depth-=1
            k+=1
        if depth:raise ValueError('Unbalanced creator location')
        a,b=tokens[j+1][2],tokens[k-1][1];body=text[a:b]
        if any(t[0]=='location' for t in tokens[j+2:k-1]):raise ValueError('Nested creator locations require manual review; unchanged')
        if not re.search(r'\bproxy_pass\s+http://127\.0\.0\.1:8796\s*;',body):raise ValueError('Creator upstream differs; unchanged')
        directives=re.findall(r'(?m)^\s*proxy_read_timeout\s+[^;]+;',body)
        if len(directives)>1:raise ValueError('Duplicate timeout directives; unchanged')
        changed=re.sub(r'(?m)^(\s*proxy_read_timeout\s+)[^;]+;',r'\g<1>300s;',body) if directives else body+'    proxy_read_timeout 300s;\n'
        matches.append((a,b,changed))
    if len(matches)!=1:raise ValueError('Expected exactly one creator location; unchanged')
    a,b,body=matches[0];return text[:a]+body+text[b:]
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--dry-run',action='store_true');args=parser.parse_args()
    check=subprocess.run(['nginx','-t'],capture_output=True,text=True)
    if check.returncode:raise SystemExit('Existing Nginx validation failed; unchanged\n'+check.stderr)
    dump=subprocess.run(['nginx','-T'],capture_output=True,text=True,check=True).stdout
    paths=[Path(p).resolve() for p in re.findall(r'^# configuration file (.+):$',dump,re.M)]
    candidates=[]
    for path in dict.fromkeys(paths):
        if path.is_file():
            text=path.read_text()
            if re.search(r'\blocation\s+(?:\^~\s+)?/creators/\s*\{',text):candidates.append((path,text))
    if len(candidates)!=1:raise SystemExit('Cannot uniquely locate the active /creators/ location; unchanged')
    path,original=candidates[0];updated=update_text(original)
    if updated==original:print('Creator proxy read timeout already 300s.');return
    if args.dry_run:print('Would update only /creators/ proxy read timeout to 300s in',path);return
    folder=Path('/root/itea-nginx-backups');folder.mkdir(mode=0o700,exist_ok=True)
    backup=folder/(path.name+'.mail-timeout.'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ'));shutil.copy2(path,backup)
    try:
        path.write_text(updated)
        subprocess.run(['nginx','-t'],check=True)
        subprocess.run(['nginx','-s','reload'],check=True)
    except Exception:
        shutil.copy2(backup,path)
        raise
    print('OK: only /creators/ proxy read timeout set to 300s; Nginx validated and reloaded. Backup:',backup)
if __name__=='__main__':main()
