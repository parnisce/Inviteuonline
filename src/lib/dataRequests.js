// A couple's request to see, take a copy of, or delete their personal data. It goes to Support as a normal ticket, so a
// person checks who is asking before anything is sent or removed. (Privacy laws such as the Philippine Data Privacy Act
// give people these rights; self-service deletion is deliberately not automatic.)
export const DATA_REQUESTS = {
  export: {
    subject: 'Data request: send me a copy of my data',
    body: (email) => `Please send me a copy of the personal data you hold about me and my wedding workspace.\nAccount email: ${email}`,
    done: 'Request sent. We will reply to your account email.',
  },
  delete: {
    subject: 'Data request: delete my account',
    body: (email) => `Please delete my account and the personal data connected to it.\nAccount email: ${email}\nI understand this cannot be undone once confirmed.`,
    done: 'Request sent. We will confirm with you by email before anything is deleted.',
  },
}
