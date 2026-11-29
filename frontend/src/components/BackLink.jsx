import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';

export default function BackLink({ to, children }) {
  return (
    <Link to={to} className="back-link">
      <ChevronLeft size={18} aria-hidden />
      {children}
    </Link>
  );
}
