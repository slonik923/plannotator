#!/bin/bash
# Publish the stack to our fork (origin): fork/main and every topic branch. A sync rewrites them, so this pushes with
# --force-with-lease (refuses if origin moved since we last fetched it). Never pushes to upstream.
source "$(dirname "$0")/lib.sh"
git fetch -q origin
git push --force-with-lease origin "$STACK" 'refs/heads/topic/*:refs/heads/topic/*'
