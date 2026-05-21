import sys

filepath = 'frontend/src/pages/ProjectRiskSheet.jsx'
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace('{dept?.name || Dept #}', '{dept?.name || `Dept #${deptId}`}')

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)
