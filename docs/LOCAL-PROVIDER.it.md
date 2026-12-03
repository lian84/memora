# Provider locale OpenAI-compatible

Memora espone un provider chat `local` per un endpoint OpenAI-compatible come
Ollama, LM Studio o un gateway personale. Puoi configurarlo da
**Amministrazione → Modelli → Provider locale OpenAI-compatible**; l’editor
scrive atomicamente il file `models.json` di Pi e preserva gli altri provider.
Il file resta modificabile a mano per i campi avanzati.

## Configurazione manuale

Crea o modifica:

```text
$MEMORA_DATA_DIR/.pi/models.json
```

Esempio per un server OpenAI-compatible:

```json
{
  "$schema": "https://pi.dev/schemas/models.schema.json",
  "providers": {
    "local": {
      "name": "Locale OpenAI-compatible",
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

`id` è il nome del modello atteso dall’endpoint; `models.json` può elencare più
modelli. Usa lo stesso ID provider `local` in Memora. Mantieni il file in modo
`0600` se contiene credenziali.

Se l’endpoint richiede una API key, puoi usare l’interpolazione ambiente di Pi
(`"apiKey": "$LOCAL_API_KEY"`) e fornire `LOCAL_API_KEY` al servizio, oppure
salvare la chiave nel secret store di Memora. Un endpoint locale senza
autenticazione può omettere `apiKey`.

## Selezionarlo in Memora

1. configura l’endpoint in **Amministrazione → Modelli**;
2. seleziona **Locale (OpenAI-compatible)** come provider chat;
3. scegli uno dei modelli del catalogo Pi;
4. salva.

L’editor aggiorna il catalogo locale dopo il salvataggio. Se modifichi
`models.json` a mano, riavvia Memora quando il catalogo è già in cache.

Il provider locale è disponibile per chat, progetti e automazioni. Il Memory
Curator opzionale resta limitato a OpenRouter e OpenCode Go.

## Note

- L’endpoint deve essere raggiungibile dalla macchina che esegue Memora.
- Usa la base URL OpenAI-compatible che include il prefisso API, di solito
  terminante in `/v1`.
- L’editor amministrativo è il percorso consigliato; la modifica manuale resta
  disponibile per i campi avanzati di `models.json`.
- Non esporre un endpoint locale senza autenticazione su Internet.
