import sys

filepath = 'frontend/src/pages/ProjectRiskSheet.jsx'
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

import re
content = re.sub(
    r"import \{([^}]+)\} from 'lucide-react'",
    r"import {\1, ChevronDown, ChevronUp} from 'lucide-react'",
    content
)

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)
