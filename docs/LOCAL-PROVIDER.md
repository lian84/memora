# Local OpenAI-compatible provider

Memora exposes a `local` chat provider for an OpenAI-compatible endpoint such as
Ollama, LM Studio or a personal gateway. Configure it from **Administration →
Models → Local OpenAI-compatible provider**; the editor writes Pi's
`models.json` atomically and preserves other providers. The file can also be
edited manually for advanced fields.

## Manual configuration

Create or edit:

```text
$MEMORA_DATA_DIR/.pi/models.json
```

Example for an OpenAI-compatible server:

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "local": {
      "name": "Local OpenAI-compatible",
      "baseUrl": "http://127.0.0.1:11434/v1",
      "api": "openai-completions",
      "models": [
        {
          "id": "qwen3:8b",
          "name": "Qwen3 8B",
          "input": ["text"],
          "cost": { "input": 0, "output": 0, "cacheRead": 0, "cacheWrite": 0 },
          "contextWindow": 32768,
          "maxTokens": 4096
        }
      ]
    }
  }
}
```

The `id` is the model name expected by the endpoint; `models.json` can list
multiple models. Use the same provider ID `local` in Memora. Keep the file mode
`0600` when it contains credentials.

If the endpoint requires an API key, either add it to `models.json` with Pi's
environment interpolation (`"apiKey": "$LOCAL_API_KEY"`) and provide
`LOCAL_API_KEY` to the service, or save a key in Memora's secret store. A local
endpoint with no authentication can omit `apiKey`.

## Select it in Memora

1. restart Memora after changing `models.json`;
2. open **Administration → Models**;
3. select **Locale (OpenAI-compatible)** as the chat provider;
4. choose one of the models from the Pi catalog;
5. save.

The local provider is available for chat, projects and automations. The optional
Memory Curator remains limited to OpenRouter and OpenCode Go.

## Notes

- The endpoint must be reachable from the machine running Memora.
- Use the OpenAI-compatible base URL that includes the API prefix, usually
  ending in `/v1`.
- This is a manual configuration; an admin editor for `models.json` is a later
  milestone.
- Do not expose an unauthenticated local endpoint to the public Internet.
