import QrCodeModal from "./QrCodeModal";
import Tooltip, { TooltipDisplayMode } from "./Tooltip";
import Copy from "./assets/copy.svg";
import CopyCheck from "./assets/copycheck.svg";
import QrCode from "./assets/qr_code.svg";
import { useAddressNames } from "./hooks/useAddressNames";
import { toCopyAddress, toDisplayAddress } from "./utils/address";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

interface KasLinkProps {
  linkType: "transaction" | "block" | "address";
  linkAdditionalParams?: string;
  to: string;
  className?: string;
  copy?: boolean;
  qr?: boolean;
  link?: boolean;
  active?: boolean;
  shorten?: boolean;
  resolveName?: boolean;
  mono?: boolean;
}

const linkTypeToAddress: Record<KasLinkProps["linkType"], string> = {
  transaction: "/transactions/",
  block: "/blocks/",
  address: "/addresses/",
};

const KasLink = ({ to, linkType, copy, qr, link, shorten, resolveName, mono }: KasLinkProps) => {
  const [clicked, setClicked] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const linkHref = linkTypeToAddress[linkType] + to;

  const { data: addressNames, isLoading } = useAddressNames();

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleClick = () => {
    navigator.clipboard.writeText(linkType === "address" ? toCopyAddress(to) : to);
    setClicked(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setClicked(false), 1000);
  };

  if (!to) {
    return <></>;
  }

  const splitAt = linkType === "address" ? 13 : 8;
  const displayTo = linkType === "address" ? toDisplayAddress(to) : to;
  let displayValue: string | React.ReactNode = shorten
    ? displayTo.substring(0, splitAt) + "…" + displayTo.substring(displayTo.length - 8)
    : displayTo;

  if (!isLoading && linkType === "address" && addressNames && addressNames[to] && resolveName) {
    displayValue = (
      <>
        <span className="hidden md:inline">
          <Tooltip message={displayTo} display={TooltipDisplayMode.Hover}>
            {/*<div className="bg-accent-yellow inline-block text-alert rounded-full px-2 h-5 content-center text-center text-nowrap">*/}
            {addressNames[to]}
            {/*</div>*/}
          </Tooltip>
        </span>
        <span className="md:hidden">{addressNames[to]}</span>
      </>
    );
  }

  return (
    <span>
      <span className={"break-all " + (mono ? "font-mono tracking-tighter" : "")}>
        {link && linkHref ? (
          <Link className="text-link dark:text-blue-400 hover:underline" to={linkHref}>
            {displayValue}
          </Link>
        ) : (
          displayValue
        )}
      </span>
      <span className="fill-gray-500 dark:fill-gray-400">
        <Tooltip message={"Copied"} display={TooltipDisplayMode.Click} clickTimeout={1000}>
          {copy &&
            (!clicked ? (
              <Copy
                className="hover:fill-primary mx-1 inline h-4 w-4 align-middle hover:cursor-pointer"
                onClick={handleClick}
                onKeyDown={(e: React.KeyboardEvent) => e.key === "Enter" && handleClick()}
                role="button"
                tabIndex={0}
                aria-label="Copy to clipboard"
              />
            ) : (
              <CopyCheck className="mx-1 inline h-4 w-4 align-middle" aria-label="Copied" />
            ))}
        </Tooltip>

        {qr && (
          <QrCode
            className="hover:fill-primary relative inline h-4 w-4 align-middle hover:cursor-pointer"
            onClick={() => setShowQr(!showQr)}
            onKeyDown={(e: React.KeyboardEvent) => e.key === "Enter" && setShowQr(!showQr)}
            role="button"
            tabIndex={0}
            aria-label={showQr ? "Close QR code" : "Show QR code"}
          />
        )}
      </span>
      {showQr && <QrCodeModal value={to} setShowQr={setShowQr} />}
    </span>
  );
};

export default KasLink;
