import React from 'react';
import {
  Laptop,
  HeartHandshake,
  ShoppingCart,
  PiggyBank,
  Sparkles,
  Home,
  Wallet,
  Coins,
  ShieldCheck,
  TrendingUp,
  CreditCard,
  Building,
  Briefcase,
  Zap,
  LucideProps,
} from 'lucide-react';

interface FundIconProps extends LucideProps {
  name: string;
}

export const FundIcon: React.FC<FundIconProps> = ({ name, ...props }) => {
  switch (name) {
    case 'Laptop':
      return <Laptop {...props} />;
    case 'HeartHandshake':
      return <HeartHandshake {...props} />;
    case 'ShoppingCart':
      return <ShoppingCart {...props} />;
    case 'PiggyBank':
      return <PiggyBank {...props} />;
    case 'Sparkles':
      return <Sparkles {...props} />;
    case 'Home':
      return <Home {...props} />;
    case 'Wallet':
      return <Wallet {...props} />;
    case 'Coins':
      return <Coins {...props} />;
    case 'ShieldCheck':
      return <ShieldCheck {...props} />;
    case 'TrendingUp':
      return <TrendingUp {...props} />;
    case 'CreditCard':
      return <CreditCard {...props} />;
    case 'Building':
      return <Building {...props} />;
    case 'Briefcase':
      return <Briefcase {...props} />;
    case 'Zap':
      return <Zap {...props} />;
    default:
      return <Coins {...props} />;
  }
};
