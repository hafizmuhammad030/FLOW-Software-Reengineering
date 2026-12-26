# FLOW Phase 3 — local demonstration
This kit contains the GitHub v1.0 source snapshot in base/, the locally implemented v2.0 in app/, and real local screenshots and test outputs in evidence/. The snapshot is included for comparison with the current implementation.

## Run
Use Node.js 22 or newer. From app/ run npm ci. On Linux CPU-only systems, set ONNXRUNTIME_NODE_INSTALL_CUDA=skip before installation to skip the optional CUDA download. Set a disposable data directory and JWT secret, then seed and start. Example PowerShell

    $env:FLOW_DATA = "$PWD\demo-data"
    $env:JWT_SECRET = [guid]::NewGuid().ToString()
    npm run seed
    npm start

Open http://localhost:3000 and sign in as coordinator@ucp.edu.pk with flow123. Other demo users are admin@ucp.edu.pk, sana@ucp.edu.pk, bilal@ucp.edu.pk and hod@ucp.edu.pk, with the same password. Seed clears the selected database. Never point FLOW_DATA at real data. If JWT_SECRET is absent, a random process-local key is generated and sessions expire on restart.

The bundled quantized MiniLM model runs locally. It provides embeddings for semantic retrieval. Bloom also uses task-verb cues. The CQI and assistant responses are grounded in computed figures and curated text. This is not a generative LLM. Review all drafts before saving. PDF and DOCX extraction supports text-based documents, not scanned-image OCR.

## Verify
Run npm test, npm run measure and npm run accuracy in app/. The last two print JSON. Evidence/ contains outputs from the report run. Tests use a temporary data directory for HTTP checks. Accuracy uses 50 author-labelled synthetic questions and is not an independent validation. Benchmarks are in-process, not HTTP latency.

## Version history

The original v1.0 source is retained in the repository root and in `base/`. The current local implementation is in `app/`. Jira is linked for reference. Remote Jira state was not verified during the local demo.

## Sources
GitHub snapshot: https://github.com/hafizmuhammad030/FLOW-Software-Reengineering/releases/tag/v1.0
Jira board: https://hafizmuhammad1805.atlassian.net/jira/software/projects/SCRUM/boards/1/backlog
Model: https://huggingface.co/Xenova/all-MiniLM-L6-v2 (Apache-2.0).
The original v1 snapshot is included for comparison and retains its original code.
