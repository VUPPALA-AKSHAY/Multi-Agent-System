# Sample execution trace

This recording is bundled as `frontend/example.json`. Choose **View recorded example** on the home screen, or **History → Recorded example · Python meetup invitation**, to inspect the three outputs without running the model.

The local app ran this brief through Cloudflare Workers AI with Granite 4.0 H Micro:

> Write a two-sentence invitation to a beginner Python meetup on Friday at 4 pm in Room 12. Ask students to bring a laptop.

## Planner

```json
{
  "task": {
    "audience": "Beginner Python students",
    "required_content": [
      "invitation",
      "date and time",
      "location",
      "equipment requirement"
    ],
    "constraints": [
      "two sentences maximum",
      "formal tone"
    ]
  }
}
```

The planner inferred a formal tone. The user did not require one. The writer and reviewer also assumed the meetup includes hands-on coding. This is an example of why a person should still check the final text.

## Writer

Join us Friday at 4 PM in Room 12 for a beginner Python meetup! Please bring a laptop to follow along with our hands-on coding session.

## Reviewer

You are invited to our Beginner Python Meetup on Friday at 4:00 PM in Room 12. Please bring a laptop to participate in the hands-on coding session.

The reviewer preserved the time, room and laptop request and changed the tone. The interface copies this result. It does not send invitations.
