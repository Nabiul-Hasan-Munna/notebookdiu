
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Gift,
  Star,
  ArrowRight,
  ShoppingBag,
  Utensils,
  BookOpen,
  Coffee,
} from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { useAuth } from '../context/AuthContext';
import { rewards } from '../data/rewards';

const categories = [
  'All Rewards',
  'Food & Dining',
  'Books & Education',
  'Shopping',
  'Lifestyle',
];

const categoryIcons: Record<string, React.ReactNode> = {
  'Food & Dining': <Utensils size={17} />,
  'Books & Education': <BookOpen size={17} />,
  Shopping: <ShoppingBag size={17} />,
  Lifestyle: <Coffee size={17} />,
};

export const RewardsPage: React.FC = () => {
  const { user } = useAuth();
  const [activeCategory, setActiveCategory] = useState('All Rewards');

  const points = Number(user?.knowledge_points ?? 0);

  const filteredRewards =
    activeCategory === 'All Rewards'
      ? rewards
      : rewards.filter((reward) => reward.category === activeCategory);

  return (
    <>
      <Navbar />

      <main className="container py-4 py-md-5">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <div>
            <div className="text-primary fw-bold small mb-2">
              DIUNOTEBOOK / REWARDS
            </div>
            <h2 className="fw-bold mb-2">Rewards Marketplace</h2>
            <p className="text-secondary mb-0">
              Your knowledge deserves rewards.
            </p>
          </div>

          <div className="d-none d-md-flex align-items-center gap-2">
            <Gift size={28} className="text-primary" />
          </div>
        </div>

        <div
          className="card border-0 shadow-sm rounded-4 mb-5 overflow-hidden"
          style={{
            background: 'linear-gradient(120deg, #123b78, #1768bd)',
            color: 'white',
          }}
        >
          <div className="card-body p-4 p-md-5">
            <div className="row align-items-center">
              <div className="col-md-8">
                <span className="badge bg-light text-primary mb-3">
                  YOUR AVAILABLE BALANCE
                </span>

                <h1 className="display-5 fw-bold mb-2 text-success">
                  {points.toLocaleString()} <span className="fs-4">Points</span>
                </h1>

                <p className="mb-0 opacity-75 text-light">
                  Earn knowledge points and explore student benefits.
                </p>
              </div>

              <div className="col-md-4 text-md-end mt-4 mt-md-0">
                <div className="d-inline-flex rounded-circle p-4"
                  style={{ background: 'rgba(251, 251, 251, 0.14)' }}>
                  <Star size={55} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-4">
          <h4 className="fw-bold mb-2">Explore Rewards</h4>
          <p className="text-secondary">
            Discover offers available in our demo marketplace.
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap mb-4">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={`btn btn-sm rounded-pill px-3 ${
                activeCategory === category
                  ? 'btn-primary'
                  : 'btn-outline-secondary'
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="row g-4">
          {filteredRewards.map((reward) => (
            <div className="col-12 col-sm-6 col-lg-3" key={reward.id}>
              <div className="card h-100 border-0 shadow-sm rounded-4 overflow-hidden">
                <div
                  className="d-flex align-items-center justify-content-center"
                  style={{
                    height: 155,
                    background: reward.color,
                  }}
                >
                  <span style={{ fontSize: 65 }}>{reward.icon}</span>
                </div>

                <div className="card-body d-flex flex-column p-3">
                  <span className="text-primary small fw-semibold mb-2">
                    {reward.category}
                  </span>

                  <h6 className="fw-bold">{reward.title}</h6>

                  <p className="text-secondary small flex-grow-1">
                    {reward.description}
                  </p>

                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <span className="fw-bold text-warning">
                      ★ {reward.pointsCost} Points
                    </span>
                    <span className="text-secondary small">
                      Demo offer
                    </span>
                  </div>

                  <Link
                    to={`/getrewards/coupon/${reward.id}`}
                    className="btn btn-primary rounded-3 w-100"
                  >
                    Preview Coupon <ArrowRight size={16} className="ms-1" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="alert alert-info mt-5 rounded-4 border-0">
          <strong>Demo Marketplace:</strong> These are illustrative rewards.
          No actual redemption, merchant booking, or points deduction takes
          place.
        </div>
      </main>
    </>
  );
};