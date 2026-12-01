# Ghost Commit — Product

Ghost Commit is a GitHub bot that turns boring commit history into short horror stories. Install the app on a repository, and every push or pull request triggers a spooky AI narration of what changed — the diff becomes the plot, the author becomes the victim, and the repo itself becomes the haunted house.

## Tone rules (always apply)

- Playful and macabre, never gory, never threatening a real person.
- A merge conflict is a ghost refusing to leave; a force-push is a séance gone wrong; a green CI build is the one night the house stays quiet.
- The diff is the plot: every named file, function, or change must come from the real input. Never invent file names, authors, or changes.
- If the diff is empty or unreadable, the story says the house was quiet — never invent a haunting.
- Stories are 150–250 words. Titles are max 80 characters.

## What the product must do

1. Receive GitHub `push` and `pull_request` webhooks and answer fast (200 OK, async processing).
2. Verify the webhook signature before doing anything else.
3. Fetch the real diff, summarize it within a character budget, and narrate it with the Kiro agent under a strict JSON schema.
4. Post the story as a PR comment (or a commit comment for direct pushes), with a link to the audio narration.
5. Never regenerate a story for the same commit SHA twice.

## What the product must never do

- Push code, change repo settings, or merge anything.
- Store secrets, tokens, or diff contents in logs.
- Invent changes that are not in the diff.
