#!/bin/bash
cd "$(dirname "$0")" || exit 1
python3 run.py || { echo "Could not start. See README.md for help."; read -r -p "Press Return to close."; exit 1; }
