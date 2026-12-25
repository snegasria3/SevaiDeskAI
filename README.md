# SevaiDesk AI

A Tamil-first preparation assistant for Tamil Nadu e-Sevai service counters, built with Sarvam AI (Sarvam 105B, Saaras, Bulbul and Document AI). It lists what each application needs, prepares photos and documents, keeps sample customer records and resumes unfinished work. The operator submits on the official portal; this is not a government site.

## Setup

Requires Python 3.12 and Node.js 22.12+ (22.x).

```sh
git clone https://github.com/snegasria3/SevaiDeskAI.git
cd SevaiDeskAI
python -m venv .venv
```

Activate the environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

On macOS or Linux, use `. .venv/bin/activate`.

```sh
pip install -r backend/requirements.txt
cd frontend
npm ci
cd ..
python -m scripts.provision_operator --username demo
python -m scripts.run_local
```

Open <http://127.0.0.1:8172/>, or <http://127.0.0.1:8172/#centre> for customer records.

### Sarvam AI

Copy `.env.example` to `.env` and set:

```ini
SARVAM_API_KEY=your-key
SARVAM_PROCESS_CALL_LIMIT=30
SARVAM_MAX_CALLS_PER_TURN=4
VAULT_ENABLED=true
LOCAL_UPLOADS=true
```

Then, instead of `run_local`:

```sh
cd frontend
npm run build
cd ..
python -m scripts.serve
```
