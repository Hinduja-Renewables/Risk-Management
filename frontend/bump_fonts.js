const fs = require('fs');
const path = require('path');

const directory = 'src';

function processDirectory(dir) {
    let updatedFiles = 0;
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            updatedFiles += processDirectory(fullPath);
        } else if (file.endsWith('.jsx') || file.endsWith('.js')) {
            const content = fs.readFileSync(fullPath, 'utf8');
            let newContent = content;
            
            // Sequential replacement using function to avoid cascading issues
            // (e.g. text-xs -> text-sm -> text-base)
            newContent = newContent.replace(/(?<![-a-zA-Z0-9])(text-\[8px\]|text-\[9px\]|text-\[10px\]|text-\[11px\]|text-xs|text-sm)(?![-a-zA-Z0-9])/g, (match) => {
                if (match === 'text-[8px]') return 'text-[9px]';
                if (match === 'text-[9px]') return 'text-[10px]';
                if (match === 'text-[10px]') return 'text-[11px]';
                if (match === 'text-[11px]') return 'text-[12px]';
                if (match === 'text-xs') return 'text-sm';
                if (match === 'text-sm') return 'text-base';
                return match;
            });

            if (newContent !== content) {
                fs.writeFileSync(fullPath, newContent, 'utf8');
                updatedFiles++;
            }
        }
    }
    return updatedFiles;
}

console.log(Updated  + processDirectory(directory) +  files.);
