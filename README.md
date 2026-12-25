# x402 Payment Requirements Verifier (Apify)

Product page: https://xsi-hq.github.io/paid-apify-catalog/x402-payment-requirements-verifier/

GitHub Action that runs the public Apify Actor [xsi/x402-payment-requirements-verifier](https://apify.com/xsi/x402-payment-requirements-verifier) and writes the dataset rows to results.json.

The Actor is paid per event on Apify and is billed to the Apify account whose token you provide. No Base USDC wallet is needed.

## Usage

~~~yaml
name: Run x402 Payment Requirements Verifier
on:
  workflow_dispatch:

jobs:
  run:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - id: result
        uses: xsi-hq/x402-payment-requirements-verifier-action@v1
        with:
          apify-token: ${{ secrets.APIFY_TOKEN }}
          urls: |
            https://example.com
          max-charge-usd: '0.50'
      - uses: actions/upload-artifact@v4
        with:
          name: x402-requirements
          path: x402-requirements
~~~

Store your Apify API token as a repository secret named APIFY_TOKEN (Settings, Secrets and variables, Actions). You can create a free Apify account and copy the token from Apify Console, Settings, API & Integrations.

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| apify-token | yes |  | Apify API token of the account that runs and pays for the Actor (pay per event on Apify). |
| urls | no |  | Public x402 endpoint URLs, one per line. Optional if url is set. |
| url | no |  | Single public x402 endpoint URL, alternative to urls. |
| method | no | GET | HTTP method used for the unpaid probe request. Schema default is GET. |
| output-dir | no | x402-requirements | Directory where results.json is written. |
| max-charge-usd | no | 1 | Maximum amount in USD the Actor run may charge to the Apify account, at least 0.01. Sent as maxTotalChargeUsd. |
| timeout-seconds | no | 600 | Maximum time to wait for the Actor run, from 30 to 3600 seconds. |

## Outputs

| Output | Description |
|---|---|
| row-count | Number of dataset rows written to results.json. |
| error-count | Number of dataset rows that carry an error. |
| results-json | Path of results.json. |
| output-dir | Directory containing the result files. |

## Price

Pricing is set by the Actor on Apify and can change: see the [pricing page](https://apify.com/xsi/x402-payment-requirements-verifier/pricing). On the FREE plan, read from the public Apify API on 2026-12-25, one requirements report costs $0.02. The Actor probes the endpoint without sending a payment. max-charge-usd caps what one run can charge.

## Links

- Actor on the Apify Store: https://apify.com/xsi/x402-payment-requirements-verifier
- Apify MCP tool for AI agents: https://mcp.apify.com?tools=xsi/x402-payment-requirements-verifier
- XSI-Ai: https://xsi-ai.com

## n8n workflow

Importable n8n workflow: [n8n/x402-payment-requirements-verifier-n8n.json](n8n/x402-payment-requirements-verifier-n8n.json). It calls the public paid Apify Actor [xsi/x402-payment-requirements-verifier](https://apify.com/xsi/x402-payment-requirements-verifier) at `https://api.apify.com/v2/acts/xsi~x402-payment-requirements-verifier/run-sync-get-dataset-items` with a `maxTotalChargeUsd` cap. The buyer uses their own Apify token and pays on Apify. No Base USDC wallet is required. This file is not an n8n library listing.

## Make blueprint

Importable Make blueprint: [make/x402-payment-requirements-verifier-make.json](make/x402-payment-requirements-verifier-make.json). In the Make Scenario Builder, open the three dots menu, choose Import blueprint, and select this file. It uses the Make HTTP module to call the public paid Apify Actor [xsi/x402-payment-requirements-verifier](https://apify.com/xsi/x402-payment-requirements-verifier) at `https://api.apify.com/v2/acts/xsi~x402-payment-requirements-verifier/run-sync-get-dataset-items` with `maxTotalChargeUsd=1`. Replace `YOUR_APIFY_TOKEN` in the Authorization header with your own Apify API token. The buyer uses their own Apify token and pays on Apify. No Base USDC wallet is required.

## Activepieces flow

Importable Activepieces flow: [activepieces/x402-payment-requirements-verifier-activepieces.json](activepieces/x402-payment-requirements-verifier-activepieces.json). In Activepieces, open Automations, choose Import Flow, and select this file. It uses the Activepieces HTTP piece to POST to the public paid Apify Actor [xsi/x402-payment-requirements-verifier](https://apify.com/xsi/x402-payment-requirements-verifier) at `https://api.apify.com/v2/acts/xsi~x402-payment-requirements-verifier/run-sync-get-dataset-items` with `maxTotalChargeUsd=1`. Replace `YOUR_APIFY_TOKEN` in the Authorization header with your own Apify API token. The buyer uses their own Apify token and pays on Apify. No Base USDC wallet is required.

## License

MIT
