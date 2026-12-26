# FLOW — Functional Learning Outcome Workflow

Course analysis and assessment workflow for the Software Re-engineering project. The repository keeps the original v1.0 source at the root and includes the later local implementations for review.

## Source layout

| Location | Contents |
| --- | --- |
| Root | Original v1.0 Express/NeDB source and its original dependency files |
| `phase2/` | Local Phase 2 integration prototype, review screen, tests and integration notes |
| `phase3/app/` | Runnable v2.0 application with browser UI, role-based API, assessment calculations, local semantic features and tests |
| `phase3/base/` | v1 source snapshot used for comparison tests |
| `phase3/evidence/` | Local demo screenshots, test results, measurements and sample outline |
| `phase3/README.md` | Setup, limitations and verification notes |

## Run the current application

Install Node.js 22 or newer. From the repository root, run the following in PowerShell.

```powershell
cd phase3/app
$env:ONNXRUNTIME_NODE_INSTALL_CUDA = "skip"
npm ci
$env:FLOW_DATA = "$PWD\demo-data"
$env:JWT_SECRET = [guid]::NewGuid().ToString()
npm run seed
npm start
```

Open http://localhost:3000. The demo coordinator is `coordinator@ucp.edu.pk` and the demo password is `flow123`. Other demo roles are listed in `phase3/README.md`.

**Seed clears the selected database.** Use a disposable directory only. Demo credentials and sample data are for local evaluation. Do not expose this instance to the internet with the demo accounts enabled.

The quantized MiniLM model is included under its Apache-2.0 license and runs locally on CPU. The semantic features combine embeddings, task cues and measured values. They do not use a generative LLM. Scanned PDFs require OCR before upload.

## Verification

From `phase3/app`, run `npm test`. The local suite covers refactor parity, calculations, semantic features and the HTTP workflow. Run `npm run measure` and `npm run accuracy` for local measurements. Accuracy uses author-labelled synthetic questions and is not an independent evaluation.

The Phase 2 folder is an earlier prototype. See `phase2/INTEGRATION.md` for its Ollama requirements and limitations. The original root source is retained for reference.

## Project links

- [Original v1.0 release](https://github.com/hafizmuhammad030/FLOW-Software-Reengineering/releases/tag/v1.0)
- [Jira backlog](https://hafizmuhammad1805.atlassian.net/jira/software/projects/SCRUM/boards/1/backlog)
