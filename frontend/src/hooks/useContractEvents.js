import { useEffect, useCallback, useRef } from 'react';

/**
 * useContractEvents Hook
 * Subscribes to smart contract events with proper cleanup
 * Task 4: Event listening - Listen to contract events in real-time
 * 
 * Best Practice: Uses contract.off() in cleanup function to prevent memory leaks
 */
const useContractEvents = (contract, eventName, callback, enabled = true) => {
    // Use ref to keep callback stable across re-renders
    const callbackRef = useRef(callback);

    useEffect(() => {
        callbackRef.current = callback;
    }, [callback]);

    const stableCallback = useCallback((...args) => {
        callbackRef.current(...args);
    }, []);

    useEffect(() => {
        if (!contract || !enabled || !eventName) return;

        try {
            // Subscribe to event
            contract.on(eventName, stableCallback);

            console.log(`📡 Subscribed to ${eventName} events`);
        } catch (err) {
            console.error(`Failed to subscribe to ${eventName}:`, err);
        }

        // Cleanup: remove listener when component unmounts or dependencies change
        return () => {
            try {
                contract.off(eventName, stableCallback);
                console.log(`🔌 Unsubscribed from ${eventName} events`);
            } catch (err) {
                console.error(`Failed to unsubscribe from ${eventName}:`, err);
            }
        };
    }, [contract, eventName, stableCallback, enabled]);
};

/**
 * useMultipleContractEvents Hook
 * Subscribe to multiple events at once
 */
export const useMultipleContractEvents = (contract, events, enabled = true) => {
    useEffect(() => {
        if (!contract || !enabled || !events || events.length === 0) return;

        const subscriptions = [];

        events.forEach(({ name, handler }) => {
            try {
                contract.on(name, handler);
                subscriptions.push({ name, handler });
                console.log(`📡 Subscribed to ${name}`);
            } catch (err) {
                console.error(`Failed to subscribe to ${name}:`, err);
            }
        });

        return () => {
            subscriptions.forEach(({ name, handler }) => {
                try {
                    contract.off(name, handler);
                } catch (err) {
                    console.error(`Failed to unsubscribe from ${name}:`, err);
                }
            });
        };
    }, [contract, events, enabled]);
};

export default useContractEvents;
