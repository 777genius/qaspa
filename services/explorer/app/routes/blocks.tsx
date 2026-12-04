import KasLink from "../KasLink";
import PageTable from "../PageTable";
import Box from "../assets/box.svg";
import { AnimatedValue } from "../components/AnimatedValue";
import { useBlockdagInfo } from "../hooks/useBlockDagInfo";
import { useBlockReward } from "../hooks/useBlockReward";
import { useBlocks } from "../hooks/useBlocks";
import { useIncomingBlocks } from "../hooks/useIncomingBlocks";
import { useTransactionsCount } from "../hooks/useTransactionsCount";
import Card from "../layout/Card";
import CardContainer from "../layout/CardContainer";
import FooterHelper from "../layout/FooterHelper";
import HelperBox from "../layout/HelperBox";
import MainBox from "../layout/MainBox";
import dayjs from "dayjs";
import localeData from "dayjs/plugin/localeData";
import localizedFormat from "dayjs/plugin/localizedFormat";
import relativeTime from "dayjs/plugin/relativeTime";
import numeral from "numeral";
import { useMemo } from "react";

dayjs().locale("en");
dayjs.extend(relativeTime);
dayjs.extend(localeData);
dayjs.extend(localizedFormat);

export function meta() {
  return [
    { title: "Kaspa Blocks List | Kaspa Explorer" },
    {
      name: "description",
      content:
        "Explore recent Kaspa blocks. View height, timestamp, transactions, block hash, and miner details in real-time.",
    },
    { name: "keywords", content: "Kaspa blocks, blockchain explorer, latest blocks, transactions, miners" },
  ];
}

export default function Blocks() {
  const { data: blockDagInfo, isLoading: isLoadingBlockDagInfo } = useBlockdagInfo();
  const { data: blockReward, isLoading: isLoadingBlockReward } = useBlockReward();
  const { data: transactionsCount, isLoading: isLoadingTxCount } = useTransactionsCount();
  const { data: blocks = [], isError: isBlocksError } = useBlocks(20);
  const { blocksPerSecond, newBlockHashes, blocks: liveBlocks } = useIncomingBlocks();

  // Merge live blocks with initial blocks, preferring live data
  const displayBlocks = useMemo(() => {
    if (liveBlocks.length > 0) {
      // Use live blocks when available
      return liveBlocks.slice(0, 10).map((b) => ({
        hash: b.block_hash,
        blueScore: b.blueScore,
        timestamp: b.timestamp,
        txCount: b.txCount,
      }));
    }
    // Fallback to initial blocks from API
    return blocks.slice(0, 10);
  }, [liveBlocks, blocks]);

  // Generate row class names for new blocks
  const rowClassNames = useMemo(() => {
    return displayBlocks.map((block) =>
      newBlockHashes.has(block.hash) ? "block-new" : ""
    );
  }, [displayBlocks, newBlockHashes]);

  const totalTxCount = isLoadingTxCount || !transactionsCount
    ? ""
    : Math.floor(((transactionsCount?.regular ?? 0) + (transactionsCount?.coinbase ?? 0)) / 1_000_000).toString();

  // Format BPS - use live data if available, fallback to network design (10 bps)
  const bpsDisplay = blocksPerSecond > 0 ? `${numeral(blocksPerSecond).format("0.0")} bps` : "10 bps";

  return (
    <>
      <MainBox>
        <CardContainer title="Blocks">
          <Card
            loading={isLoadingBlockDagInfo}
            title="Total blocks"
            value={
              <AnimatedValue
                value={numeral(blockDagInfo?.virtualDaaScore).format("0,0")}
                duration={1200}
              />
            }
          />
          <Card loading={isLoadingTxCount} title="Total transactions" value={`> ${totalTxCount} M `} />
          <Card
            title="Average block time"
            value={
              <AnimatedValue
                value={bpsDisplay}
                duration={800}
              />
            }
          />
          <Card
            loading={isLoadingBlockReward}
            title="Block rewards"
            value={`${numeral(Number(blockReward?.blockreward || 0) / 100000000).format("0.00")} KAS`}
          />
        </CardContainer>
      </MainBox>

      <div className="flex w-full flex-col rounded-4xl bg-white dark:bg-slate-800 p-4 text-left sm:p-8">
        <HelperBox>
          Blocks are arriving with a speed of{" "}
          <AnimatedValue
            value={blocksPerSecond > 0 ? numeral(blocksPerSecond).format("0.0") : "~10"}
            className="font-medium"
            duration={800}
          />{" "}
          blocks per second. The network is currently at block{" "}
          <AnimatedValue
            value={numeral(blockDagInfo?.virtualDaaScore).format("0,0")}
            className="font-medium"
            duration={1200}
          />.
        </HelperBox>

        <PageTable
          className="text-black"
          headers={["Timestamp", "Hash", "BlueScore", "TX Count"]}
          additionalClassNames={{ 1: "overflow-hidden " }}
          rowKeys={displayBlocks.map((block) => block.hash)}
          rowClassNames={rowClassNames}
          rows={displayBlocks.map((block) => [
            dayjs(Number(block.timestamp)).format("HH:mm:ss"),
            <KasLink key={block.hash} linkType="block" link to={block.hash} mono />,
            block.blueScore,
            block.txCount,
          ])}
        />
      </div>
      <FooterHelper icon={Box}>
        <span>
          A block is a secure, sequential record in the blockchain containing verified transactions, a unique hash, and
          a reference to the previous block, ensuring data integrity.
        </span>
      </FooterHelper>
    </>
  );
}
