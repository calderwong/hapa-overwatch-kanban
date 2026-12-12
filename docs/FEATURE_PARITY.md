# Interface coverage

Read the [project guide](../README.md) and [agent instructions](../AGENTS.md) before checking this source edition. The steps below are for verification. They do not establish a live deployment or release approval.


| Capability | UI | API | CLI | Data source | Authorization | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Review a task | Select a project and inspect its column | `GET /v1/projects/{id}/state` | `npm run cli -- state` for the configured board | Events in the selected project log | Use a disposable project root. A missing log can be initialized from its seed. | Match project ID, task ID and column on the same snapshot. Stop if the CLI selects another project. | Source package only, no live owner log required |
| Inspect the service contract | The board shows application state | `GET /capabilities` | `node bin/overwatch-kanban.mjs help` | Route and command declarations | Approved test installation | Compare listed commands with the API declaration. Avoid move and message commands. | The two inventories may differ |
