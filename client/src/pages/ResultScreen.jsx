import React from 'react'
import '../styles/result.css'
import CommonArea from '../components/CommonArea.jsx'
import ResultLeftArea from './ResultLeftArea.jsx'

export default function ResultScreen({ ctx }) {
  const { socket, room, player, messages, setScreen, endMessage, survivors } = ctx

  return (
    <div className="screen">
      <div className="result-content">
        <ResultLeftArea ctx={ctx} />
        <CommonArea ctx={ctx} hideRoomInfoPanel={true} />
      </div>
    </div>
  )
}