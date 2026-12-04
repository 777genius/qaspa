import React from "react";
import { Link } from "react-router";

interface PrivacyNoticeProps {
  type: "stealth-address" | "stealth-output";
}

export const PrivacyNotice: React.FC<PrivacyNoticeProps> = ({ type }) => {
  if (type === "stealth-address") {
    return (
      <div className="bg-purple-50 border border-purple-200 rounded-xl p-6 my-4">
        <div className="flex items-start gap-3">
          <span className="text-2xl">🔒</span>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-purple-800 mb-2">
              Privacy Protected Address
            </h3>
            <p className="text-purple-700 mb-3">
              This is a <strong>stealth address</strong>. By design, stealth
              addresses provide receiver privacy and cannot be publicly tracked.
            </p>
            <ul className="text-sm text-purple-600 space-y-1 mb-3">
              <li className="flex items-center gap-2">
                <span>•</span>
                <span>Balance and transaction history are not publicly visible</span>
              </li>
              <li className="flex items-center gap-2">
                <span>•</span>
                <span>Only the owner with the scan key can identify their transactions</span>
              </li>
              <li className="flex items-center gap-2">
                <span>•</span>
                <span>This is a privacy feature, not a limitation</span>
              </li>
            </ul>
            <Link
              to="/docs/stealth"
              className="text-sm text-purple-600 hover:text-purple-800 hover:underline"
            >
              Learn more about stealth addresses →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (type === "stealth-output") {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-purple-100 text-purple-700 rounded-full text-sm">
        <span>🔒</span>
        <span>
          Stealth output: recipient address is cryptographically hidden
        </span>
      </div>
    );
  }

  return null;
};

export default PrivacyNotice;
