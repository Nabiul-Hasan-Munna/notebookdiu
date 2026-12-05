
export interface Reward {
  id: string;
  title: string;
  category: string;
  pointsCost: number;
  description: string;
  merchant: string;
  terms: string[];
  couponCode: string;
  validity: string;
  icon: string;
  color: string;
}

export const rewards: Reward[] = [
  {
    id: 'food-001',
    title: 'Student Dining Discount',
    category: 'Food & Dining',
    pointsCost: 100,
    description: 'Enjoy a special student discount on selected dining offers.',
    merchant: 'DIUNOTEBOOK Food Partners',
    terms: ['Demo offer only', 'Show the coupon preview to the merchant'],
    couponCode: 'DIUFOOD100',
    validity: 'Demo validity',
    icon: '🍕',
    color: '#fff0e6',
  },
  {
    id: 'book-001',
    title: 'Academic Book Discount',
    category: 'Books & Education',
    pointsCost: 150,
    description: 'Explore exclusive educational and academic book offers.',
    merchant: 'DIUNOTEBOOK Book Partners',
    terms: ['Demo offer only', 'Applicable to selected books'],
    couponCode: 'DIUBOOK150',
    validity: 'Demo validity',
    icon: '📚',
    color: '#ffffff',
  },
  {
    id: 'shop-001',
    title: 'Online Shopping Offer',
    category: 'Shopping',
    pointsCost: 200,
    description: 'Discover special online shopping benefits for students.',
    merchant: 'DIUNOTEBOOK Shopping Partners',
    terms: ['Demo offer only', 'Subject to merchant conditions'],
    couponCode: 'DIUSHOP200',
    validity: 'Demo validity',
    icon: '🛍️',
    color: '#ffffff',
  },
  {
    id: 'life-001',
    title: 'Coffee & Lifestyle Offer',
    category: 'Lifestyle',
    pointsCost: 75,
    description: 'Enjoy lifestyle benefits and coffee shop offers.',
    merchant: 'DIUNOTEBOOK Lifestyle Partners',
    terms: ['Demo offer only', 'Selected participating outlets'],
    couponCode: 'DIULIFE075',
    validity: 'Demo validity',
    icon: '☕',
    color: '#ffffff',
  },
];