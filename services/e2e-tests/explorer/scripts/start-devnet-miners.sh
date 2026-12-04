#!/bin/sh
set -eu

api_url="${TESTNET_CONTROLLER_API:-http://localhost:8081/api/v1}"

wait_for_seed() {
    attempt=0
    while [ "$attempt" -lt 90 ]; do
        if curl --fail --silent "$api_url/nodes" | jq -e 'any(.[]; .name == "seed")' >/dev/null 2>&1; then
            return 0
        fi
        attempt=$((attempt + 1))
        sleep 2
    done
    echo "Controller did not report a ready seed node" >&2
    curl --fail --silent "$api_url/nodes" >&2 || true
    return 1
}

wait_for_seed
seed_id=$(curl --fail --silent "$api_url/nodes" | jq -er '.[] | select(.name == "seed") | .id')

index=1
while [ "$index" -le 3 ]; do
    response=$(curl --fail --silent --show-error -X POST "$api_url/miners" \
        -H "Content-Type: application/json" \
        -d "{\"target_node\": \"$seed_id\", \"payout_address\": \"kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6cqmuuq4\", \"threads\": 2}")
    printf '%s' "$response" | jq -e '.id and .name' >/dev/null
    index=$((index + 1))
done

attempt=0
while [ "$attempt" -lt 30 ]; do
    if curl --fail --silent "$api_url/miners" | jq -e 'length >= 3' >/dev/null 2>&1; then
        echo "Devnet controller, seed node and three miner agents are registered."
        exit 0
    fi
    attempt=$((attempt + 1))
    sleep 2
done

echo "Expected three registered miners; current response:" >&2
curl --fail --silent "$api_url/miners" >&2 || true
exit 1
