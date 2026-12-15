# project/api

Vercel HTTP entry points. Keep this directory directly under the deployment root so Vercel discovers every endpoint.

Application folder: [project/api](../../../project/api). This guide is stored outside the deployment root.

## Files

| File | Purpose |
| --- | --- |
| [admin.js](../../../project/api/admin.js) | Authenticated admin operations, content, settings, knowledge sync, and Studio commands. |
| [chat.js](../../../project/api/chat.js) | Public persona chat answers backed by published knowledge and model retrieval. |
| [enquiry.js](../../../project/api/enquiry.js) | Public contact-form submissions. |
| [home.js](../../../project/api/home.js) | Public profile and product directory reads. |
| [media.js](../../../project/api/media.js) | Access-controlled hosted media delivery. |
| [my-purchases.js](../../../project/api/my-purchases.js) | Verified buyer purchase recovery. |
| [payments.js](../../../project/api/payments.js) | Checkout, free claims, and purchase/payment operations. |
| [profile.js](../../../project/api/profile.js) | Published profile and portfolio reads. |
| [razorpay-webhook.js](../../../project/api/razorpay-webhook.js) | Razorpay payment-event signature verification and processing. |
| [rsvp.js](../../../project/api/rsvp.js) | Public event attendance responses. |
| [site.js](../../../project/api/site.js) | Published site settings and offerings. |
| [track.js](../../../project/api/track.js) | Public engagement recording. |

Regenerate folder guides from support/ with `npm run docs:folders`.
