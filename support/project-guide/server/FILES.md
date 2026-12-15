# project/server

Server-only application services, repositories, provider integrations, and authorization used by the API handlers.

Application folder: [project/server](../../../project/server). This guide is stored outside the deployment root.

## Files

| File | Purpose |
| --- | --- |
| [account.js](../../../project/server/account.js) | Personal account settings and credential changes. |
| [adminActivity.js](../../../project/server/adminActivity.js) | Admin activity records and validation. |
| [assets.js](../../../project/server/assets.js) | Owner-bound hosted asset records and access rules. |
| [assetStorage.js](../../../project/server/assetStorage.js) | Supabase Storage operations for hosted assets. |
| [auth.js](../../../project/server/auth.js) | Registration, password checks, login finalization, and signed sessions. |
| [buyerAccess.js](../../../project/server/buyerAccess.js) | Verified buyer identities and private delivery access. |
| [catalogue.js](../../../project/server/catalogue.js) | Shared catalogue item validation and persistence. |
| [chatHistory.js](../../../project/server/chatHistory.js) | Public persona conversation logging. |
| [chunker.js](../../../project/server/chunker.js) | Knowledge text chunking. |
| [commerce.js](../../../project/server/commerce.js) | Commerce models and purchase response normalization. |
| [config.js](../../../project/server/config.js) | Server environment and feature configuration. |
| [embed.js](../../../project/server/embed.js) | Embedding model integration. |
| [engage.js](../../../project/server/engage.js) | Updates, schedules, events, and enquiries. |
| [events.js](../../../project/server/events.js) | Event validation and public event shapes. |
| [extract.js](../../../project/server/extract.js) | Text extraction from uploaded documents. |
| [gemini.js](../../../project/server/gemini.js) | Gemini model requests and response handling. |
| [governance.js](../../../project/server/governance.js) | Platform roles, customer settings, and moderation. |
| [home.js](../../../project/server/home.js) | Public directory data composition. |
| [http.js](../../../project/server/http.js) | HTTP parsing, errors, and request helpers. |
| [indexer.js](../../../project/server/indexer.js) | Knowledge synchronization and embedding indexing. |
| [invites.js](../../../project/server/invites.js) | Invitation creation, lookup, and ownership. |
| [knowledgeBoundary.js](../../../project/server/knowledgeBoundary.js) | Published knowledge and tenant visibility boundaries. |
| [paymentCrypto.js](../../../project/server/paymentCrypto.js) | Encryption and decryption of private payment snapshots. |
| [paymentService.js](../../../project/server/paymentService.js) | Checkout and verified payment lifecycle. |
| [platform.js](../../../project/server/platform.js) | Platform administrator operations. |
| [platformSupport.js](../../../project/server/platformSupport.js) | Support case lifecycle and owner/member access. |
| [profile.js](../../../project/server/profile.js) | Profile extraction, normalization, contributions, offerings, and publication. |
| [publicRepository.js](../../../project/server/publicRepository.js) | Owner-scoped public data repository. |
| [razorpay.js](../../../project/server/razorpay.js) | Razorpay API and signature helpers. |
| [rsvpService.js](../../../project/server/rsvpService.js) | Attendance response validation and persistence. |
| [search.js](../../../project/server/search.js) | Vector and keyword knowledge retrieval. |
| [site.js](../../../project/server/site.js) | Site/portfolio settings and publication. |
| [store.js](../../../project/server/store.js) | Files, folders, topics, templates, and writing repositories. |
| [studioAssistant.js](../../../project/server/studioAssistant.js) | Administrative AI conversation and command review flow. |
| [studioChatHistory.js](../../../project/server/studioChatHistory.js) | Private saved Studio conversations. |
| [studioOperations.js](../../../project/server/studioOperations.js) | Authorized execution of reviewed Studio commands. |
| [studioPlan.js](../../../project/server/studioPlan.js) | Studio command-plan validation. |
| [studioReviews.js](../../../project/server/studioReviews.js) | Saved review proposals and one-time approval checks. |
| [supabase.js](../../../project/server/supabase.js) | Server-side Supabase client. |
| [tags.js](../../../project/server/tags.js) | Tag validation and normalization. |
| [tenant.js](../../../project/server/tenant.js) | Tenant lookup and access scoping. |
| [track.js](../../../project/server/track.js) | Profile and offering engagement metrics. |

Regenerate folder guides from support/ with `npm run docs:folders`.
