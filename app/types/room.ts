import type { CardDeckId } from "~/utils/card-decks"

export type StoryStatus = 'pending' | 'active' | 'voting' | 'voted' | 'completed'

export type VotesMap = Record<string, string>

export interface Room {
    id: string
    name: string
    description: string | null
    adminUserId: string
    cardDeckId: CardDeckId
    cardValues: string[]
    activeStoryTitle: string | null
    createdAt: string
    updatedAt: string
    created_at: string
    updated_at: string
}

export interface Story {
    id: string
    roomId: string
    room_id: string
    title: string
    status: StoryStatus
    sortOrder: number
    finalEstimate: number | null
    voteAverage: number | null
    voteCount: number
    createdAt: string
    updatedAt: string
    created_at: string
    updated_at: string
}

export interface Profile {
    userId: string
    user_id: string
    name: string
    avatar: string | null
}

export interface Player {
    id: string
    name: string
    avatar: string
    isModerator: boolean
    isOnline: boolean
    isAnonymous: boolean
}

export interface TransferCandidate {
    id: string
    name: string
    avatar: string
    isOnline: boolean
    isAnonymous: boolean
}

export interface ConnectedRoomUser {
    id: string
    name: string
    avatar: string
}

export interface RoomMetadataState {
    room: Room | null
    players: Player[]
}

export interface RoomRealtimeState extends RoomMetadataState {
    stories: Story[]
}

export interface RoomRealtimeSnapshot extends RoomRealtimeState {
    revision: number
    votes: VotesMap
}

export interface RoomSocketBootstrap {
    syncSequence: number
    user: ConnectedRoomUser
    metadata: RoomMetadataState
}

export type RoomRealtimeServerMessage =
    | ({ type: 'snapshot' } & RoomRealtimeSnapshot)
    | { type: 'presence', players: Player[] }
    | { type: 'votes', storyId: string, votes: VotesMap }
    | { type: 'poke', id: string, fromUserId: string }
    | { type: 'room_deleted' }
    | { type: 'error', code: string, message: string }

export type RoomConnectionStatus =
    | 'idle'
    | 'connecting'
    | 'connected'
    | 'reconnecting'
    | 'disconnected'
