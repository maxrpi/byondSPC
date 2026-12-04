# byondSPC

An educational semiconductor statistical process control simulator. Run with:

    docker compose up --build -d

Open http://localhost:8080 (or the Docker host's address). Set SPC_PORT to change the host port.

The browser runs independent simulations; no account, database, external scripts or network API is required. Use Guided mode to learn with visible faults, or Challenge mode to diagnose hidden faults. Process wafers, select a sampling interval, adjust the recipe, or clean/calibrate the tool. Finish a run for a fault timeline and diagnosis feedback.

The model is illustrative, not fab-calibrated. Film thickness is Gaussian; particle arrivals are Poisson conditional on tool state, with random, edge or clustered spatial patterns. Inspection is imperfect. A die fails if it contains a modeled killer particle or the wafer thickness is outside specification. Control limits are fixed from a known healthy baseline, not recalculated during faults. Costs are fictional training units. Browser refresh resets the run.

The thickness chart uses individual measurements and known baseline sigma; the count chart uses a baseline Poisson c-chart with equal inspection area. A run of eight thickness measurements on one side of center is an additional signal, not proof of a fault. The Poisson normal-approximation limits are illustrative and discrete false alarm rates differ from Gaussian charts.
