#!/bin/bash
# Certbot certificate auto-renewal and Nginx reload script
# Target: PRR Portal Gateway SSL Cert

echo "[*] Initializing SSL Certificate validity checks..."

# Run certbot dry-run/renewal verification hooks
certbot renew --non-interactive --post-hook "systemctl reload nginx"

if [ $? -eq 0 ]; then
    echo "[+] SSL Certificate checked and processed successfully."
else
    echo "[-] Certificate renewal check encountered an error. Check certbot logs."
    exit 1
fi
