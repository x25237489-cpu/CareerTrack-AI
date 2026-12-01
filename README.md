# CareerTrack-AI
AI-powered personal job application tracker, recruitment analytics and career management dashboard.

## CareerAgent approval centre

The signed-in workspace can now show private CareerAgent packages beside the application tracker. Each package includes the employer posting, full job description, fit review, CV draft and cover-letter draft. Approve or reject only after checking all details. The decision is recorded against a server-computed fingerprint of the exact package; stale or changed packages cannot be approved. A decision does not itself submit an application.

The new tables and function are defined in `supabase/careeragent_approval.sql`. Anonymous users have no read access. Authenticated users can read only their own rows and can decide packages through the restricted `careeragent_decide_package` function. Direct browser writes to packages are denied. A private worker will later create packages and process approved ones; its credentials must stay in a private host, never in this repository or browser code.

