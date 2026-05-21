import sys

filepath = 'frontend/src/pages/ProjectRiskSheet.jsx'
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

idx1 = content.find('                        <form onSubmit={editingRisk ? handleRiskSave : handleAddRisk} className="p-8 overflow-y-auto space-y-6">')
idx2 = content.find('                                {!(isDeptLevel && !editingRisk) && (')

if idx1 != -1 and idx2 != -1:
    print(content[idx1:idx2])
else:
    print('Not found')
