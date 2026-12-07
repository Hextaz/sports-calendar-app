# IBU fixtures

`events.reconstructed.json` and `competitions.reconstructed.json` are **not captured responses**.
They were written by hand from the field names and codes used by the open-source
[`biathlon`](https://pypi.org/project/biathlon/) client (v1.8.0), because the IBU API answered
401 to every route except `/Seasons` from the cloud machine used to build this project.

To replace them with real data, from a machine where the API answers:

```bash
curl -s "https://biathlonresults.com/modules/sportapi/api/Events?SeasonId=2627&Level=1" > events.json
curl -s "https://biathlonresults.com/modules/sportapi/api/Competitions?EventId=<an EventId from events.json>" > competitions.json
```

then trim them to a couple of items, rename them, and update `ibu.test.ts`.
