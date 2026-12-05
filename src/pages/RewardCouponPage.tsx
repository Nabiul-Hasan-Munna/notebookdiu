
import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Printer, Gift } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { rewards } from '../data/rewards';

export const RewardCouponPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  const reward = rewards.find((item) => item.id === id);

  if (!reward) {
    return (
      <>
        <Navbar />
        <div className="container py-5 text-center">
          <h3>Coupon not found</h3>
          <Link to="/getrewards" className="btn btn-primary mt-3">
            Back to Rewards
          </Link>
        </div>
      </>
    );
  }

  const printCoupon = () => {
    window.print();
  };

  return (
    <>
      <Navbar />

      <main className="container py-4 py-md-5">
        <Link
          to="/getrewards"
          className="text-decoration-none text-secondary d-inline-flex align-items-center gap-2 mb-4"
        >
          <ArrowLeft size={17} /> Back to Rewards
        </Link>

        <div className="text-center mb-4">
          <Gift size={35} className="text-primary mb-2" />
          <h3 className="fw-bold">Your Reward Coupon</h3>
          <p className="text-secondary">
            Preview your selected student reward.
          </p>
        </div>

        <div
          className="card border-0 shadow rounded-4 mx-auto overflow-hidden"
          style={{ maxWidth: 650 }}
          id="printable-coupon"
        >
          <div
            className="text-white text-center p-4"
            style={{
              background: 'linear-gradient(120deg, #123b78, #1768bd)',
            }}
          >
            <div className="small fw-bold opacity-75">
              DIUNOTEBOOK REWARDS
            </div>
            <h3 className="fw-bold mt-2 mb-0">{reward.title}</h3>
            <div className="mt-2 small">{reward.category}</div>
          </div>

          <div className="card-body p-4 p-md-5 text-center">
            <div
              className="rounded-4 p-4 mb-4"
              style={{ background: reward.color }}
            >
              <div style={{ fontSize: 60 }}>{reward.icon}</div>
              <h5 className="fw-bold mt-2">{reward.merchant}</h5>
              <p className="text-secondary mb-0">
                {reward.description}
              </p>
            </div>

            <div className="mb-4">
              <div className="text-secondary small fw-bold">
                DEMO COUPON CODE
              </div>
              <h2 className="fw-bold text-primary mt-2">
                {reward.couponCode}
              </h2>
            </div>

            <div className="d-flex justify-content-center mb-4">
              <div className="border rounded-4 p-3 bg-white">
                <QRCodeSVG
                  value={`DIUNOTEBOOK-DEMO:${reward.id}:${reward.couponCode}`}
                  size={180}
                  level="H"
                  includeMargin
                />
              </div>
            </div>

            <div className="fw-bold mb-2">Scan QR Code</div>
            <p className="text-secondary small">
              This QR code is for demonstration only. It does not validate
              or redeem a real offer.
            </p>

            <hr />

            <div className="text-start">
              <div className="d-flex justify-content-between mb-3">
                <span className="text-secondary">Points value</span>
                <strong>{reward.pointsCost} Points</strong>
              </div>

              <div className="d-flex justify-content-between mb-3">
                <span className="text-secondary">Validity</span>
                <strong>{reward.validity}</strong>
              </div>

              <h6 className="fw-bold mt-4">Terms & Conditions</h6>
              <ul className="small text-secondary">
                {reward.terms.map((term) => (
                  <li key={term}>{term}</li>
                ))}
              </ul>
            </div>

            <div className="alert alert-warning small text-start mt-4 mb-0">
              <strong>Demo mode:</strong> No points have been deducted.
              This coupon is not valid for actual merchant redemption.
            </div>
          </div>
        </div>

        <div className="text-center mt-4 no-print">
          <button
            type="button"
            className="btn btn-primary px-4 rounded-3"
            onClick={printCoupon}
          >
            <Printer size={17} className="me-2" />
            Print Coupon
          </button>
        </div>
      </main>

      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }

          #printable-coupon,
          #printable-coupon * {
            visibility: visible;
          }

          #printable-coupon {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            max-width: 100% !important;
            box-shadow: none !important;
          }

          .no-print {
            display: none !important;
          }

          @page {
            margin: 12mm;
          }
        }
      `}</style>
    </>
  );
};