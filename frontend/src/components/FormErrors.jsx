export default function FormErrors({ messages }) {
  if (!messages?.length) return null;
  return (
    <div className="alert error" role="alert">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}
