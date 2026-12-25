# 13 | Billing: Plans and credits

_Type /clear first. Enable Clerk Billing for users and organizations and add the Team plan ($49/month, key `team`, same features as Pro) if the agent doesn't do it. Choose 'Approve, I'll build in a fresh session', then /clear and 'build plan NN'. Test card: 4242 4242 4242 4242._

---

Now connect real billing with Clerk Billing using the clerk billing skill, where a person buys Pro and a team admin buys Team.

The Upgrade button opens Clerk's checkout, and limits and features come from the plan of whatever is open, Personal or a team, checked on the server every time. An unpaid team can invite people but not generate.

Every paid action spends those monthly generations, gives them back when a job fails, and can never charge twice or go over the limit, even with a double click, a retry or five requests at once.

Show the plan and generations left in the studio.
