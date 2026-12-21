# Handover

Recitation game for 'The Lion and the Mouse' (Worker), built for an iPad Air 2 on iOS 15.

## Decisions (why)

- Gemini Live transcription via gemini-gateway; `/token` requires Origin and is rate limited by a Workers binding to stop abuse.
- Recogniser-dropped opening words aren't marked wrong, to avoid discouraging the child.
- Progress in localStorage (`lm-game1`), old prompter scores carried over.

## Rejected options

- None recorded yet. Add them here as they come up.
