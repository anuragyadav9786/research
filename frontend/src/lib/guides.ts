export interface Guide {
  slug: string;
  title: string;
  /** Search result and card text. */
  summary: string;
  sections: { title: string; text: string[] }[];
  next: { href: string; label: string };
}

/** Beginner guides under /learn. Facts here must hold for years: rules and
 * limits that SEBI changes are described, not quoted. */
export const GUIDES: Guide[] = [
  {
    slug: "why-look-at-months",
    title: "Why look at months, not one yearly number?",
    summary: "What “12% a year” leaves out, and how to read a fund month by month instead.",
    sections: [
      {
        title: "One number hides the ride",
        text: [
          "Most places describe a fund with one number, such as “12% a year”. It sounds as if the money grows a little every month. It almost never does.",
          "Think of a school report that shows only your average mark. Two students can have the same average when one scored about the same in every test and the other went from top to bottom and back. The average cannot tell you which is which. The separate marks can.",
        ],
      },
      {
        title: "The number can change when nothing happened",
        text: [
          "“Last 1 year” always means the 12 months up to today. Every month, a new month comes in and the oldest one drops out. This is called a trailing return.",
          "Say a fund fell 10% in January and then did not move at all. At the end of December its 1-year return is −10%. One month later January drops out, and the 1-year return is 0%. The fund looks much better, but it did nothing.",
        ],
      },
      {
        title: "How to read the months",
        text: [
          "Each bar on a fund's page is one month. Green means it went up and orange means it went down.",
          "Ask three things. How many months went down? How bad was the worst one? Could you have left your money alone through it?",
        ],
      },
      {
        title: "What months cannot tell you",
        text: [
          "One good or bad month says very little, so look at many of them together. More up months do not always mean more money, either: one big fall can undo several small rises.",
          "So use the months to understand the ride, and the total to see where it ended. Neither one tells you what will happen next.",
        ],
      },
    ],
    next: { href: "/learn/guess-the-month", label: "Can you guess the next month?" },
  },
  {
    slug: "monthly-saving-sip",
    title: "What is an SIP?",
    summary: "How investing a fixed amount every month works, and what it can and cannot do for you.",
    sections: [
      {
        title: "A fixed amount, every month",
        text: [
          "SIP stands for systematic investment plan. You choose a fund, an amount and a date. The money leaves your bank account on that date every month and buys units of the fund.",
          "An SIP is a way of paying in. It is not a kind of fund, so two SIPs can carry very different risks.",
        ],
      },
      {
        title: "Why the price you pay changes",
        text: [
          "The same amount buys more units when the price is low and fewer when it is high. Say you invest ₹1,000 a month. At a price of ₹50 you get 20 units. At ₹40 you get 25.",
          "This spreads your buying over many prices, so you do not have to guess the right day.",
        ],
      },
      {
        title: "What it does not do",
        text: [
          "An SIP does not protect you from a loss. If the fund is worth less when you need the money, you get back less than you put in.",
          "It is not always better than investing once, either. When prices rise steadily, money invested earlier has longer to grow.",
        ],
      },
      {
        title: "Changing or stopping",
        text: [
          "You can usually stop an SIP or start a new one for another amount. Stopping does not take your money out. What you have already bought stays invested until you sell it.",
        ],
      },
    ],
    next: { href: "/calculators/monthly-saving", label: "See what a monthly amount could become" },
  },
  {
    slug: "when-the-market-falls",
    title: "What happens when the market falls?",
    summary: "Why funds fall, how much growth it takes to get back, and what to check before you decide anything.",
    sections: [
      {
        title: "Falls are a normal part of investing",
        text: [
          "A fund that buys company shares falls when share prices fall. This has happened many times, and nobody knows in advance when the next fall will start or end.",
          "Your number of units stays the same in a fall. What changes is the price of each one.",
        ],
      },
      {
        title: "Getting back takes more than the fall",
        text: [
          "If ₹100 falls by 20%, you have ₹80. To get back to ₹100, that ₹80 has to grow by 25%.",
          "The bigger the fall, the wider this gap. After a 50% fall, money has to double to get back.",
        ],
      },
      {
        title: "Time matters",
        text: [
          "Some falls are over in months and others take years to recover from. Some funds never get back to their old high. So money you will need soon is at more risk in a share fund than money you can leave alone.",
        ],
      },
      {
        title: "What to look at",
        text: [
          "A fund's page shows how much it rose or fell in every month, and names its worst month. Ask yourself whether you could have sat through the orange bars.",
          "Compare the fund with its market index too, under “Monthly return above benchmark” where we have the index. If both fell by about the same, the market fell. If the fund fell much more, find out why.",
        ],
      },
    ],
    next: { href: "/market", label: "See past market rises and falls" },
  },
  {
    slug: "kinds-of-mutual-fund",
    title: "What kinds of mutual fund are there?",
    summary: "Share funds, lending funds, mixed funds and index funds in plain words, with the official names.",
    sections: [
      {
        title: "Share funds (equity)",
        text: [
          "These buy shares, which are small parts of companies. They can grow the most over long periods and can also fall sharply.",
          "Large cap funds mostly buy the biggest companies, and small cap funds mostly buy small ones, which tend to swing more. Flexi cap funds choose freely between sizes. Sector funds stick to one industry, so more depends on a single idea.",
        ],
      },
      {
        title: "Lending funds (debt)",
        text: [
          "These lend money to governments and companies and earn interest. They usually move less than share funds.",
          "They can still lose money: when interest rates rise, the loans they already hold are worth less, and a borrower may fail to pay.",
        ],
      },
      {
        title: "Mixed funds (hybrid)",
        text: [
          "These hold shares and loans together. The more shares a fund holds, the more it can rise and fall, so look at the actual split and not only the name.",
        ],
      },
      {
        title: "Index funds and ETFs",
        text: [
          "These copy a market index such as the Nifty 50 instead of picking investments. They aim to match the index, so they fall when it falls. An ETF is bought and sold on the stock exchange, like a share.",
        ],
      },
      {
        title: "Compare like with like",
        text: [
          "A small cap fund and a lending fund do different jobs, so comparing their growth says little. Compare a fund with others of its own kind.",
        ],
      },
    ],
    next: { href: "/research", label: "Browse funds by kind" },
  },
  {
    slug: "yearly-fee-expense-ratio",
    title: "What is an expense ratio?",
    summary: "The yearly fee every mutual fund takes, how you pay it, and how to read it.",
    sections: [
      {
        title: "A yearly fee for running the fund",
        text: [
          "Every fund charges for its costs, such as managing the money and keeping records. The charge is a percentage of what you have invested, called the expense ratio. At 1%, a year costs about ₹100 for every ₹10,000.",
        ],
      },
      {
        title: "You never see a bill",
        text: [
          "The fund takes the fee out of its own money a little each day, before the day's price is worked out. So the growth you see is what was left after the fee.",
          "You pay it in bad years as well as good ones.",
        ],
      },
      {
        title: "Fees add up",
        text: [
          "A fee is taken every year, and money that goes on fees can no longer grow. Over a long time, a small difference in the yearly fee can become a large amount.",
        ],
      },
      {
        title: "How to read it",
        text: [
          "Compare fees between funds of the same kind. Index funds are usually cheap because nobody picks the investments, and share funds usually cost more than lending funds.",
          "A low fee does not make a fund good, and a high one does not mean better results. Fees can change, so check the date beside the figure.",
          "We split the yearly cost in two: the fund house's own fee, and the cost of buying and selling investments with taxes. The second part can be very high for a new fund, because it is buying everything for the first time.",
        ],
      },
    ],
    next: { href: "/research", label: "Look up a fund's yearly fee" },
  },
];
