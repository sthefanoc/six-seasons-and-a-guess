# Remember the pizza, but can’t remember the title?

You hear a line and picture Troy and Abed’s housewarming. You remember the die, the pizza, and the different ways the evening could go. Which class on Greendale’s course list was that again?

Select **Season 3** and **Episode 4**. Just above **Submit Guess**, you’ll see the title and a reminder.

> **Remedial Chaos Theory**
>
> A roll of the die decides who gets the pizza at Troy and Abed’s housewarming.

## Browse before you guess

Every one of the 110 episodes now has a one-sentence description. Change the season or episode to compare stories. Browsing costs no attempts and reveals no extra dialogue. Only submitting a guess counts toward your three tries.

The preview follows the episode in the picker, even when the game automatically moves to the next untried episode. A screen reader can announce the new selection and summary together. After the game, the Episode Report Card shows the story behind the answer.

## How the game keeps the answer hidden

The preview looks up the selected title in a local collection. It never needs to ask which episode supplied the day’s dialogue.

```tsx
<p>{getDescription(epMeta.title)}</p>
```

The descriptions live in `src/data/descriptions.json`, separate from generated episode metadata. This keeps them available without a network request and preserves the writing when the transcript dataset is rebuilt. A test checks every title for a nonempty description, so renaming an episode flags the matching entry for review.
