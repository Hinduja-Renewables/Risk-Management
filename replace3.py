import sys

filepath = 'frontend/src/pages/ProjectRiskSheet.jsx'
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace("const [viewerUrl, setViewerUrl] = useState(null);", "const [viewerUrl, setViewerUrl] = useState(null);\n    const [showDetails, setShowDetails] = useState(false);")

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)
