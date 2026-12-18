import { Modal, type ModalProps } from "./Modal";
export function Drawer(props: ModalProps) {
  return (
    <Modal
      {...props}
      className="ml-auto h-screen max-h-screen rounded-none content-start"
    />
  );
}
