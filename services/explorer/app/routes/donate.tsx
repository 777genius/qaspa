import MainBox from "../layout/MainBox";

export function meta() {
  return [
    { title: "Support Qaspa | Qaspa Explorer" },
    {
      name: "description",
      content: "Information about supporting Qaspa Explorer. Donations are not enabled yet.",
    },
    {
      name: "keywords",
      content: "Qaspa, support, explorer, open source",
    },
  ];
}

export default function Donate() {
  return (
    <MainBox>
      <section className="mx-auto w-full max-w-3xl rounded-2xl border border-gray-100 p-6 dark:border-slate-700 md:p-10">
        <h1>Support Qaspa Explorer</h1>
        <p className="py-6">
          Qaspa donation details are not available yet. We will publish a verified
          Qaspa-network address only after the network identity and wallet flow are
          finalized.
        </p>
        <p className="text-gray-500 dark:text-gray-400">
          Please do not send funds to addresses copied from Kaspa or other networks.
        </p>
      </section>
    </MainBox>
  );
}
