# byondSPC

An educational semiconductor statistical process control simulator. Run with:

    docker compose up --build -d

Open http://localhost:8080 (or the Docker host's address). Set SPC_PORT to change the host port.

The browser runs independent simulations; no account, database, external scripts or network API is required. Use Guided mode to learn with visible faults, or Challenge mode to diagnose hidden faults. Process wafers, select a sampling interval, adjust the recipe, or clean/calibrate the tool. Finish a run for a fault timeline and diagnosis feedback.

The model is illustrative, not fab-calibrated. Film thickness is Gaussian; particle arrivals are Poisson conditional on tool state, with random, edge or clustered spatial patterns. Inspection is imperfect. A die fails if it contains a modeled killer particle or the wafer thickness is outside specification. Control limits are fixed from a known healthy baseline, not recalculated during faults. Costs are fictional training units. Browser refresh resets the run.

The thickness chart uses individual measurements and known baseline sigma; the count chart uses a baseline Poisson c-chart with equal inspection area. A run of eight thickness measurements on one side of center is an additional signal, not proof of a fault. The Poisson normal-approximation limits are illustrative and discrete false alarm rates differ from Gaussian charts.

## Career competition (server-backed)

Training at / or /training is unchanged. Competition at /competition and instructor console at /instructor use the Node server.

On the Docker host, generate and retain two private secrets:

    umask 077
    printf 'SPC_MASTER_KEY=%s\nSPC_ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 24)" > .env
    docker compose up --build -d

Do not overwrite an existing .env containing these keys. Back up the master key and Docker career-data volume securely; changing the key invalidates old assignments and session access. The instructor password is the value of SPC_ADMIN_PASSWORD. With missing or invalid secrets, training works but competition is disabled.

Both listeners are loopback-published: instructor 8080, public students 8081. Never tunnel port 8080.

1. Instructor opens /instructor and enters the password. Generate an assignment, save the encrypted string and distribute it through the LMS.
2. Students open /competition, paste the assignment, and use their assigned ID. One attempt per case-insensitive ID per assignment. Save the private resume token (also remembered in that browser).
3. Process wafers or perform interventions until all calendar slots are consumed. Maintenance, calibration and adjustments consume time. ROI = cumulative operating profit / common capital investment; bonus = nonnegative profit times bonus percentage. Revenue is for good dies only; no escaped-defect/customer-return model yet. All costs are fictional.
4. At completion copy the result string to the LMS. Instructor pastes the original assignment and result strings (one per line), verifies/imports, and exports the leaderboard CSV. Imports are idempotent per student ID.

Assignments use AES-256-GCM with random nonces; result strings carry an HMAC-SHA256 using the random assignment key inside the encrypted assignment. Result payload is readable, not encrypted. Server signs only complete runs; instructor independently replays the decisions before accepting the score. Engine version 1 is embedded. Server-only simulation state and keys are never exposed through static file routes. Separate deterministic random streams per calendar slot ensure shared external fault opportunities, though active faults can suppress later opportunities. Session files and leaderboard live in a Docker volume; protect the host and backups because they contain plaintext internal state. Resume tokens are bearer credentials. Student IDs are self-asserted, not authenticated; instructor should distribute individual IDs and check identity through LMS. This is a single-process classroom prototype, not hardened for adversarial public hosting.

Training mode retains its original model; competition mode has a separate calendar-based engine. Default six months of 100 slots is adjustable.

## Tests

    docker compose run --rm byondspc node --test test-career.js

## Free temporary classroom access

Keep existing master and admin secrets. Add a separate SPC_CLASS_PASSWORD of at least 12 characters to .env, e.g. (only once):

    umask 077
    printf 'SPC_CLASS_PASSWORD=%s\n' "$(openssl rand -hex 8)" >> .env
    docker compose --profile public up -d --build
    docker compose logs tunnel

Distribute the HTTPS trycloudflare.com URL, class password, and assignment string. Instructor uses http://localhost:8080/instructor. Alternatively run a host cloudflared with --protocol http2 --url http://127.0.0.1:8081. Never tunnel 8080. HTTPS is mandatory for the public cookie. Quick Tunnel uses outbound TCP 7844; check campus policy and test before class. URLs change on restart and there is no uptime guarantee.

    docker compose stop tunnel

Class cookies expire after eight hours or server restart; career resume tokens persist. Public instructor routes are denied even with valid credentials. Public access fails closed without a class password and valid competition secrets. Rate limits trust Cloudflare connecting-IP headers; only use this listener behind a trusted proxy. Persistent attempts are capped at 300 by default, configurable with SPC_MAX_SESSIONS. No automatic deletion or exact disk-byte quota. Shared password is not individual identity authentication. The app has an internal Docker network, dropped capabilities, read-only root and resource limits; tunnel alone has egress. Both host ports bind to loopback.
