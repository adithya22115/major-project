package com.medicycle.service;

import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.MedicineDonationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DonationExpiryServiceTest {

    @Mock private MedicineDonationRepository donationRepository;
    @Mock private DeliveryRepository deliveryRepository;

    @InjectMocks private DonationExpiryService service;

    @Test
    void expiryCancelsActiveDeliveryJobsForExpiredDonations() {
        when(donationRepository.markExpired(any())).thenReturn(1);
        when(deliveryRepository.cancelExpiredDonationDeliveries(any())).thenReturn(1);

        service.markExpiredDonations();

        verify(donationRepository).markExpired(any());
        verify(deliveryRepository).cancelExpiredDonationDeliveries(any());
    }
}
