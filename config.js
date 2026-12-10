/*
  Central configuration for Lennon Briggs (@lennonhauls).
  Update contact details, form endpoints, payment links, and program data here.
*/
window.SITE = {
  brandName: "Lennon Briggs",
  handle: "@lennonhauls",
  networkName: "Lennon Lanes Freight Network",
  email: "lennonhauls@gmail.com",

  // Leave empty until a confirmed business phone number is available.
  // Phone contact links and buttons stay hidden while empty.
  phone: "",

  social: {
    tiktok: "https://www.tiktok.com/@lennonhauls",
    instagram: "https://www.instagram.com/lennonhauls/",
    facebook: "https://www.facebook.com/lennonhauls"
  },

  /*
    Supabase backend configuration (public/publishable values only).
    Never place a service-role key or admin secret in this file.
  */
  supabase: {
    url: "https://tyikstyidwqnfkkpnhzr.supabase.co",
    publishableKey: "sb_publishable_oS-u2gHdIk7FWTHQqQEqTQ_qHo0vsAC",
    submitEndpoint: "https://tyikstyidwqnfkkpnhzr.supabase.co/functions/v1/submit-lead",
    createOrderEndpoint: "https://tyikstyidwqnfkkpnhzr.supabase.co/functions/v1/create-order",
    approveOrderEndpoint: "https://tyikstyidwqnfkkpnhzr.supabase.co/functions/v1/approve-order",
    guideDownloadEndpoint: "https://tyikstyidwqnfkkpnhzr.supabase.co/functions/v1/get-guide-download",
    consentVersion: "2026-12-v1"
  },

  /*
    Form submission destination.
    Set `formEndpoint` to override the default Supabase Edge Function endpoint,
    or override specific forms in `formEndpoints` by form key:
    quick-contact, start-company, dispatch, lease-on, contact.
  */
  formEndpoint: "https://tyikstyidwqnfkkpnhzr.supabase.co/functions/v1/submit-lead",
  formEndpoints: {
    "quick-contact": "",
    "start-company": "",
    "dispatch": "",
    "lease-on": "",
    "contact": ""
  },

  /*
    External payment / booking links (e.g. Stripe Payment Links).
    When empty, program buttons display "Inquire About This Program"
    and route to the contact form with the program pre-selected.
  */
  paymentLinks: {
    playbook: "",
    strategyCall: "",
    authorityLaunch: "",
    mentorship: "",
    community: ""
  },

  programs: [
    {
      id: "playbook",
      name: "Hotshot Launch Playbook",
      coverImage: "assets/cover-playbook.jpg",
      price: "$47",
      priceSuffix: "",
      tag: "Start here · Digital guide",
      featured: false,
      homeSummary: "Startup workbook, cost-per-mile and budget calculator, contract template, broker packet checklist, and compliance calendar.",
      includes: [
        "Startup workbook",
        "Cost-per-mile and budget calculator",
        "Contract template",
        "Broker packet checklist",
        "Compliance calendar"
      ],
      note: ""
    },
    {
      id: "strategyCall",
      name: "1:1 Strategy Call",
      coverImage: "assets/cover-strategy-call.jpg",
      price: "$197",
      priceSuffix: "",
      tag: "Get a plan · 60-minute session",
      featured: false,
      homeSummary: "60-minute call, setup and numbers review, written action plan, and the Playbook. Fee may be credited toward Authority Launch or Mentorship within 30 days.",
      includes: [
        "60-minute 1:1 call",
        "Setup and numbers review",
        "Written action plan",
        "Hotshot Launch Playbook included",
        "Fee may be credited toward Authority Launch or Mentorship within 30 days"
      ],
      note: "The $197 call fee may be credited toward Authority Launch or First 90 Days Mentorship within 30 days."
    },
    {
      id: "authorityLaunch",
      name: "Authority Launch",
      price: "$697",
      priceSuffix: "+ government fees",
      tag: "Done with you · Government fees listed separately",
      featured: false,
      homeSummary: "Business setup guidance, registration assistance, referrals, audit-preparation checklist, and dispatch onboarding.",
      includes: [
        "Business setup guidance",
        "Registration assistance",
        "Insurance and service referrals",
        "Audit-preparation checklist",
        "Dispatch onboarding"
      ],
      note: "FMCSA and state filing fees are paid directly or itemized separately at cost."
    },
    {
      id: "mentorship",
      name: "First 90 Days Mentorship",
      coverImage: "assets/cover-mentorship.jpg",
      price: "$1,497",
      priceSuffix: "",
      tag: "Most complete · 90-day program",
      featured: true,
      homeSummary: "Kickoff call, 90-day plan, weekly group calls, private community, direct messaging, first month of dispatch, and resources.",
      includes: [
        "Kickoff call",
        "Written 90-day plan",
        "Weekly group calls",
        "Private community",
        "Direct messaging",
        "First month of dispatch",
        "Playbook and resources"
      ],
      note: ""
    },
    {
      id: "community",
      name: "Lennon Lanes Community",
      price: "$29",
      priceSuffix: "/month",
      tag: "Ongoing access · Monthly",
      featured: false,
      homeSummary: "Private group, monthly Q&A, regulatory updates, and load-board and broker tips.",
      includes: [
        "Private group",
        "Monthly Q&A",
        "Regulatory updates",
        "Load-board and broker tips"
      ],
      note: ""
    }
  ],

  // Keep aligned with the most recent regulatory review date.
  lastReviewed: "December 7, 2026"
};
