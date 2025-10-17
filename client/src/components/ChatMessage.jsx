export default function ChatMessage({ msg, prevMsg, meName }) {
  const isMe = msg.sender === meName
  const showSender = !isMe && (!prevMsg || prevMsg.sender !== msg.sender)
  return (
    <div className={`chat-message ${isMe ? 'me' : ''}`} data-sender={msg.sender}>
      {showSender && <div className="sender">{msg.sender}</div>}
      <div className="bubble">
        <div className="text">{msg.text}</div>
      </div>
    </div>
  )
}