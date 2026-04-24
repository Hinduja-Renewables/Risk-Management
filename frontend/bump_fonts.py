import os
import re

directory = r"C:\Users\Nilay\Work\Risk-Management\frontend\src"

def repl(match):
    val = match.group(0)
    if 'text-[8px]' in val: return val.replace('text-[8px]', 'text-[9px]')
    if 'text-[9px]' in val: return val.replace('text-[9px]', 'text-[10px]')
    if 'text-[10px]' in val: return val.replace('text-[10px]', 'text-[11px]')
    if 'text-[11px]' in val: return val.replace('text-[11px]', 'text-[12px]')
    if 'text-xs' in val: return val.replace('text-xs', 'text-sm')
    if 'text-sm' in val: return val.replace('text-sm', 'text-base')
    return val

pattern = re.compile(r'(?<![-a-zA-Z0-9])(?:text-\[8px\]|text-\[9px\]|text-\[10px\]|text-\[11px\]|text-xs|text-sm)(?![-a-zA-Z0-9])')

updated_files = 0
for root, dirs, files in os.walk(directory):
    for file in files:
        if file.endswith(".jsx") or file.endswith(".js"):
            filepath = os.path.join(root, file)
            with open(filepath, 'r', encoding='utf-8') as f:
                content = f.read()
            
            new_content = pattern.sub(repl, content)
                
            if new_content != content:
                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(new_content)
                updated_files += 1

print(f"Updated {updated_files} files.")
