# Security & Persistence

## Provider credentials

Vivo does not require provider credentials to be embedded in the SDK package. Keep provider authentication in the host application or a secure token-minting backend flow appropriate for your provider.

Do not hard-code long-lived production secrets into public browser bundles.

## Browser recovery data

The recovery layer may contain conversation text and application metadata in Web Storage.

Choose the storage mode intentionally:

```ts
storage: 'sessionStorage'
```

for tab-scoped recovery, or:

```ts
storage: 'localStorage'
```

for recovery that survives browser restart until expiry/cleanup.

## Cookie contents

The recovery cookie is a compact pointer. Do not redesign it to contain full `chatHistory`, audio, secrets, or large application payloads.

## Sensitive metadata

Avoid putting secrets, access tokens, passwords, or unnecessary sensitive business data into:

- `context.metadata`;
- `chatHistory.metadata`;
- KeyPass `data`;
- browser recovery checkpoints.

## Durable records

For regulated or production systems, store final conversation records on an authenticated backend with your own authorization, retention, auditing, and encryption policies.

Browser recovery should be treated as a short-lived continuity cache, not the sole system of record.

## Cleanup

Explicitly ending a completed session clears Vivo's recovery checkpoint:

```ts
await vivo.session.end('completed');
```

Manual cleanup:

```ts
vivo.session.clearRecovery();
```
