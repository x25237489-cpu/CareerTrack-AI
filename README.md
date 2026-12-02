# CareerTrack-AI
AI-powered personal job application tracker, recruitment analytics and career management dashboard.

## CareerAgent approval centre

The signed-in workspace can now show private CareerAgent packages beside the application tracker. Each package includes the employer posting, full job description, fit review, CV draft and cover-letter draft. Approve or reject only after checking all details. The decision is recorded against a server-computed fingerprint of the exact package; stale or changed packages cannot be approved. A decision does not itself submit an application.

Each CV and cover-letter draft has **Download Word** (`.docx`) and **Download PDF** buttons. The files are generated on demand in the signed-in browser from the private package. They are not placed in this public repository or uploaded to another document service. The document converters load from version-pinned CDNs with integrity checks, and the PDF font is hash-verified before use. Their license notices are in `vendor/`. An internet connection is needed for the first download. Downloaded files remain drafts and should be checked before approval.

The new tables and function are defined in `supabase/careeragent_approval.sql`. Anonymous users have no read access. Authenticated users can read only their own rows and can decide packages through the restricted `careeragent_decide_package` function. Direct browser writes to packages are denied. A private scheduled worker creates packages; approved-package submission is not connected yet. Its credentials stay in Supabase, never in this repository or browser code.

