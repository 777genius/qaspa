import { redirect } from "react-router";

export async function loader() {
  return redirect("/transactions");
}

export default function TxsRedirect() {
  return <></>; // never renders - redirect happens in loader
}
