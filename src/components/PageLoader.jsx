import { Spin } from "antd";

export default function PageLoader() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <Spin />
    </div>
  );
}
